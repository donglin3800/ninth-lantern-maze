// Maze generation for The Ninth Lantern.
// A seeded recursive-backtracker carves the passages, then a few extra
// walls are opened as loops so a wrong turn is a detour, not a dead stop.
// Shards and supplies hide in far dead ends: the risky route pays.

export const DIRS = [
  { name: "north", dx: 0, dy: -1, wall: "n", opposite: "s" },
  { name: "east", dx: 1, dy: 0, wall: "e", opposite: "w" },
  { name: "south", dx: 0, dy: 1, wall: "s", opposite: "n" },
  { name: "west", dx: -1, dy: 0, wall: "w", opposite: "e" },
];

export function makeRng(seed) {
  let state = (seed >>> 0) || 1;
  return function nextRandom() {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    state >>>= 0;
    return state / 4294967296;
  };
}

export function hashSeed(text) {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function blankCell(x, y) {
  return { x, y, walls: { n: true, e: true, s: true, w: true }, visited: false };
}

export function cellAt(maze, x, y) {
  if (x < 0 || y < 0 || x >= maze.cols || y >= maze.rows) return null;
  return maze.cells[y * maze.cols + x];
}

export function openNeighbours(maze, cell) {
  const result = [];
  for (const dir of DIRS) {
    if (cell.walls[dir.wall]) continue;
    const next = cellAt(maze, cell.x + dir.dx, cell.y + dir.dy);
    if (next) result.push({ cell: next, dir });
  }
  return result;
}

export function canStep(maze, x, y, dir) {
  const cell = cellAt(maze, x, y);
  if (!cell || cell.walls[dir.wall]) return false;
  return cellAt(maze, x + dir.dx, y + dir.dy) !== null;
}

function carvePassages(maze, rng) {
  const stack = [maze.cells[0]];
  maze.cells[0].visited = true;
  while (stack.length > 0) {
    const current = stack[stack.length - 1];
    const options = [];
    for (const dir of DIRS) {
      const next = cellAt(maze, current.x + dir.dx, current.y + dir.dy);
      if (next && !next.visited) options.push({ next, dir });
    }
    if (options.length === 0) {
      stack.pop();
      continue;
    }
    const pick = options[Math.floor(rng() * options.length)];
    current.walls[pick.dir.wall] = false;
    pick.next.walls[pick.dir.opposite] = false;
    pick.next.visited = true;
    stack.push(pick.next);
  }
}

function openLoops(maze, rng, loopCount) {
  let opened = 0;
  let guard = 0;
  while (opened < loopCount && guard < loopCount * 40 + 40) {
    guard += 1;
    const cell = maze.cells[Math.floor(rng() * maze.cells.length)];
    const dir = DIRS[Math.floor(rng() * DIRS.length)];
    const next = cellAt(maze, cell.x + dir.dx, cell.y + dir.dy);
    if (!next || !cell.walls[dir.wall]) continue;
    cell.walls[dir.wall] = false;
    next.walls[dir.opposite] = false;
    opened += 1;
  }
}

// Breadth-first distances from one cell, through open passages only.
export function distanceMap(maze, startX, startY) {
  const dist = new Array(maze.cols * maze.rows).fill(-1);
  const queue = [{ x: startX, y: startY }];
  dist[startY * maze.cols + startX] = 0;
  for (let head = 0; head < queue.length; head += 1) {
    const here = queue[head];
    const cell = cellAt(maze, here.x, here.y);
    for (const { cell: next } of openNeighbours(maze, cell)) {
      const index = next.y * maze.cols + next.x;
      if (dist[index] !== -1) continue;
      dist[index] = dist[here.y * maze.cols + here.x] + 1;
      queue.push({ x: next.x, y: next.y });
    }
  }
  return dist;
}

// The next step on a shortest path from (fromX, fromY) toward a target.
export function nextStepToward(maze, fromX, fromY, targetX, targetY) {
  if (fromX === targetX && fromY === targetY) return null;
  const dist = distanceMap(maze, targetX, targetY);
  const here = cellAt(maze, fromX, fromY);
  let best = null;
  let bestDist = Infinity;
  for (const { cell: next, dir } of openNeighbours(maze, here)) {
    const d = dist[next.y * maze.cols + next.x];
    if (d >= 0 && d < bestDist) {
      bestDist = d;
      best = dir;
    }
  }
  return best;
}

function deadEnds(maze) {
  return maze.cells.filter((cell) => openNeighbours(maze, cell).length === 1);
}

function spreadPicks(candidates, count, rng) {
  const pool = [...candidates];
  const picks = [];
  while (picks.length < count && pool.length > 0) {
    // Prefer far-apart picks: score each candidate by its distance to
    // the picks so far, with a little seeded jitter.
    let bestIndex = 0;
    let bestScore = -Infinity;
    for (let i = 0; i < pool.length; i += 1) {
      const c = pool[i];
      let nearest = 999;
      for (const p of picks) nearest = Math.min(nearest, Math.abs(p.x - c.x) + Math.abs(p.y - c.y));
      const score = nearest + c.farness * 0.6 + rng() * 3;
      if (score > bestScore) {
        bestScore = score;
        bestIndex = i;
      }
    }
    picks.push(pool.splice(bestIndex, 1)[0]);
  }
  return picks;
}

export function generateMaze(config, seed) {
  const rng = makeRng(seed);
  const maze = { cols: config.cols, rows: config.rows, cells: [] };
  for (let y = 0; y < config.rows; y += 1) {
    for (let x = 0; x < config.cols; x += 1) maze.cells.push(blankCell(x, y));
  }
  carvePassages(maze, rng);
  openLoops(maze, rng, config.loops);

  const start = { x: 0, y: config.rows - 1 };
  const fromStart = distanceMap(maze, start.x, start.y);

  // The exit gate sits in one of the farthest cells from the start.
  let exit = { x: config.cols - 1, y: 0 };
  let exitDist = -1;
  for (const cell of maze.cells) {
    const d = fromStart[cell.y * maze.cols + cell.x];
    if (d > exitDist) {
      exitDist = d;
      exit = { x: cell.x, y: cell.y };
    }
  }

  const taken = new Set([`${start.x},${start.y}`, `${exit.x},${exit.y}`]);
  const farCells = maze.cells
    .filter((cell) => !taken.has(`${cell.x},${cell.y}`))
    .map((cell) => ({ x: cell.x, y: cell.y, farness: fromStart[cell.y * maze.cols + cell.x] }))
    .filter((cell) => cell.farness >= Math.floor(exitDist * 0.35));
  const ends = deadEnds(maze)
    .filter((cell) => !taken.has(`${cell.x},${cell.y}`))
    .map((cell) => ({ x: cell.x, y: cell.y, farness: fromStart[cell.y * maze.cols + cell.x] }));

  // Ember shards first: dead ends if there are enough, far cells otherwise.
  const shardPool = ends.length >= config.shards ? ends : [...ends, ...farCells];
  const shards = spreadPicks(shardPool, config.shards, rng).map((p) => ({ x: p.x, y: p.y, taken: false }));
  for (const shard of shards) taken.add(`${shard.x},${shard.y}`);

  // Supplies (a flare, a chalk bundle) in the remaining dead ends.
  const supplyPool = ends.filter((cell) => !taken.has(`${cell.x},${cell.y}`));
  const supplies = spreadPicks(supplyPool, Math.min(2, supplyPool.length), rng).map((p, i) => ({
    x: p.x,
    y: p.y,
    kind: i === 0 ? "flare" : "chalk",
    taken: false,
  }));

  // Wardens start far from the player, spread across the maze.
  const wardenPool = farCells.filter((cell) => !taken.has(`${cell.x},${cell.y}`) && cell.farness >= Math.floor(exitDist * 0.55));
  const wardens = spreadPicks(wardenPool, config.wardens, rng).map((p) => ({ x: p.x, y: p.y }));

  return { maze, start, exit, exitDistance: exitDist, shards, supplies, wardens };
}
