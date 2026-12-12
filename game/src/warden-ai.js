// Warden behaviour for The Ninth Lantern.
// A warden patrols between far corners while the lantern is distant.
// When the player comes within sight it hunts along the shortest path,
// a little slower than a walking player, so sprinting and loops matter.
// A flare blinds wardens: they freeze while it burns.

import { DIRS, canStep, distanceMap, nextStepToward } from "./maze-generator.js";

export const WARDEN_SIGHT = 6;

export function makeWarden(spawn, index) {
  return {
    x: spawn.x,
    y: spawn.y,
    px: spawn.x,
    py: spawn.y,
    fromX: spawn.x,
    fromY: spawn.y,
    moveT: 1,
    patrolIndex: index,
    hunting: false,
    seedPhase: index * 1.7,
  };
}

function patrolTarget(maze, warden) {
  const corners = [
    { x: maze.cols - 1, y: 0 },
    { x: maze.cols - 1, y: maze.rows - 1 },
    { x: 0, y: 0 },
    { x: Math.floor(maze.cols / 2), y: Math.floor(maze.rows / 2) },
  ];
  return corners[warden.patrolIndex % corners.length];
}

export function updateWarden(warden, maze, player, dt, options) {
  // Smooth glide between cells.
  if (warden.moveT < 1) {
    warden.moveT = Math.min(1, warden.moveT + dt * options.speed);
    const t = warden.moveT;
    const ease = t * t * (3 - 2 * t);
    warden.px = warden.fromX + (warden.x - warden.fromX) * ease;
    warden.py = warden.fromY + (warden.y - warden.fromY) * ease;
    return;
  }
  warden.px = warden.x;
  warden.py = warden.y;
  if (options.blinded) return;

  const dist = distanceMap(maze, player.x, player.y);
  const myDist = dist[warden.y * maze.cols + warden.x];
  warden.hunting = myDist >= 0 && myDist <= WARDEN_SIGHT;

  let dir = null;
  if (warden.hunting) {
    dir = nextStepToward(maze, warden.x, warden.y, player.x, player.y);
  } else {
    const target = patrolTarget(maze, warden);
    if (warden.x === target.x && warden.y === target.y) {
      warden.patrolIndex += 1;
    } else {
      dir = nextStepToward(maze, warden.x, warden.y, target.x, target.y);
    }
  }
  if (!dir) {
    // Boxed in by a loop quirk: take any open step.
    dir = DIRS.find((d) => canStep(maze, warden.x, warden.y, d)) || null;
    if (!dir) return;
  }
  warden.fromX = warden.x;
  warden.fromY = warden.y;
  warden.x += dir.dx;
  warden.y += dir.dy;
  warden.moveT = 0;
}

export function wardenCaughtPlayer(warden, player) {
  const dx = warden.px - player.px;
  const dy = warden.py - player.py;
  return dx * dx + dy * dy < 0.32;
}
