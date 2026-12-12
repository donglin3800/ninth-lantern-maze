// The Ninth Lantern — game state, input and the main loop.
// Five procedural depths: gather ember shards in the dead ends, chart
// the map as you walk, dodge the wardens who hunt your light, and reach
// the exit gate before the tide floods the corridors.

import { DIRS, canStep, generateMaze, hashSeed, nextStepToward } from "./maze-generator.js";
import { VIEW, cameraFor, drawScene, formatTime, getOverlayButtons } from "./lantern-render.js";
import { LanternSound } from "./sound-synth.js";
import { makeWarden, updateWarden, wardenCaughtPlayer } from "./warden-ai.js";

const DEPTHS = [
  { name: "The Drowned Stacks", cols: 13, rows: 9, shards: 2, wardens: 0, tide: 150, loops: 4, lantern: 5.6 },
  { name: "The Salt Galleries", cols: 15, rows: 11, shards: 2, wardens: 1, tide: 185, loops: 6, lantern: 5.3 },
  { name: "The Warden's Cloister", cols: 17, rows: 11, shards: 3, wardens: 2, tide: 220, loops: 8, lantern: 5.0 },
  { name: "The Ember Vaults", cols: 19, rows: 13, shards: 3, wardens: 2, tide: 255, loops: 10, lantern: 4.8 },
  { name: "The Ninth Door", cols: 21, rows: 13, shards: 4, wardens: 3, tide: 295, loops: 12, lantern: 4.6 },
];

const canvas = document.getElementById("game-canvas");
const ctx = canvas.getContext("2d");
const sound = new LanternSound();
const params = new URLSearchParams(window.location.search);
const shotMode = params.get("shot");

const state = {
  mode: "title",
  depth: 1,
  config: DEPTHS[0],
  maze: null,
  start: { x: 0, y: 0 },
  exit: { x: 0, y: 0 },
  shards: [],
  supplies: [],
  wardens: [],
  player: { x: 0, y: 0, px: 0, py: 0, fromX: 0, fromY: 0, moveT: 1, moving: false, facing: DIRS[1] },
  explored: new Set(),
  chalkMarks: [],
  trail: [],
  shardsHeld: 0,
  chalk: 10,
  flares: 2,
  echoes: 3,
  stamina: 1,
  elapsed: 0,
  tideLeft: DEPTHS[0].tide,
  steps: 0,
  score: 0,
  bankedScore: 0,
  totalTime: 0,
  totalSteps: 0,
  lanternRadius: DEPTHS[0].lantern,
  flareT: 0,
  echoT: 0,
  graceT: 0,
  banner: "",
  bannerT: 0,
  toast: "",
  toastT: 0,
  aimAngle: -0.5,
  mouse: { x: VIEW.width / 2, y: VIEW.height / 2 },
  seed: 1,
  seedLabel: "",
  lastStars: 0,
  best: loadBest(),
};

const heldDirs = [];
let sprintHeld = false;
let bumpCooldown = 0;

function loadBest() {
  try {
    const raw = window.localStorage.getItem("ninth-lantern-best");
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function saveBest() {
  try {
    window.localStorage.setItem("ninth-lantern-best", JSON.stringify(state.best));
  } catch {
    // Storage may be unavailable; the run still counts on screen.
  }
}

function showBanner(text, seconds = 4) {
  state.banner = text;
  state.bannerT = seconds;
}

function showToast(text, seconds = 2.6) {
  state.toast = text;
  state.toastT = seconds;
}

function chartAround(x, y, radius) {
  for (let cy = y - radius; cy <= y + radius; cy += 1) {
    for (let cx = x - radius; cx <= x + radius; cx += 1) {
      if (cx < 0 || cy < 0 || cx >= state.maze.cols || cy >= state.maze.rows) continue;
      if (Math.abs(cx - x) + Math.abs(cy - y) <= radius + 1) state.explored.add(`${cx},${cy}`);
    }
  }
}

function refreshScore() {
  state.score = state.bankedScore + state.shardsHeld * 250 + state.explored.size * 2;
}

function startDepth(depth, keepTotals) {
  state.depth = depth;
  state.config = DEPTHS[depth - 1];
  const generated = generateMaze(state.config, hashSeed(`${state.seed}-depth-${depth}`));
  state.maze = generated.maze;
  state.start = generated.start;
  state.exit = generated.exit;
  state.shards = generated.shards;
  state.supplies = generated.supplies;
  state.wardens = generated.wardens.map((spawn, i) => makeWarden(spawn, i));
  state.player = {
    x: state.start.x, y: state.start.y,
    px: state.start.x, py: state.start.y,
    fromX: state.start.x, fromY: state.start.y,
    moveT: 1, moving: false, facing: DIRS[1],
  };
  state.explored = new Set();
  state.chalkMarks = [];
  state.trail = [];
  state.shardsHeld = 0;
  state.chalk = 10;
  state.flares = 2;
  state.echoes = 3;
  state.stamina = 1;
  state.elapsed = 0;
  state.tideLeft = state.config.tide;
  state.steps = 0;
  state.lanternRadius = state.config.lantern;
  state.flareT = 0;
  state.echoT = 0;
  state.graceT = 1;
  if (!keepTotals) {
    state.bankedScore = 0;
    state.totalTime = 0;
    state.totalSteps = 0;
  }
  chartAround(state.player.x, state.player.y, 2);
  refreshScore();
  state.mode = "playing";
  showBanner(
    `Depth ${depth}: ${state.config.name} — find ${state.config.shards} ember shards`,
    4.5,
  );
}

function newRun(seed) {
  state.seed = seed >>> 0 || 1;
  state.seedLabel = state.seed.toString(36).toUpperCase();
  startDepth(1, false);
}

function arriveAtCell() {
  const { player } = state;
  state.steps += 1;
  state.trail.push({ x: player.x, y: player.y });
  if (state.trail.length > 42) state.trail.shift();
  chartAround(player.x, player.y, 2);

  for (const shard of state.shards) {
    if (!shard.taken && shard.x === player.x && shard.y === player.y) {
      shard.taken = true;
      state.shardsHeld += 1;
      sound.shardPickup(state.shardsHeld);
      if (state.shardsHeld >= state.config.shards) {
        sound.gateUnlocked();
        showBanner("The exit gate is open — run for the ◆ on your map!", 4.5);
      } else {
        showToast(`Ember shard ${state.shardsHeld} of ${state.config.shards} — the gate wants more`);
      }
    }
  }
  for (const supply of state.supplies) {
    if (!supply.taken && supply.x === player.x && supply.y === player.y) {
      supply.taken = true;
      sound.supplyPickup();
      if (supply.kind === "flare") {
        state.flares += 1;
        showToast("Picked up a flare (F)");
      } else {
        state.chalk += 6;
        showToast("Picked up chalk (+6 marks)");
      }
    }
  }
  refreshScore();

  if (player.x === state.exit.x && player.y === state.exit.y) {
    if (state.shardsHeld >= state.config.shards) {
      clearDepth();
    } else {
      showToast(`The gate is sealed — ${state.config.shards - state.shardsHeld} shard(s) still missing`);
      sound.bumpWall();
    }
  }
}

function clearDepth() {
  const tideFrac = state.tideLeft / state.config.tide;
  const chartedFrac = state.explored.size / (state.maze.cols * state.maze.rows);
  state.lastStars = 1 + (tideFrac > 0.3 ? 1 : 0) + (chartedFrac < 0.72 ? 1 : 0);
  state.bankedScore += 1000 + Math.floor(state.tideLeft) * 5 + state.shardsHeld * 250 + state.explored.size * 2;
  state.totalTime += state.elapsed;
  state.totalSteps += state.steps;
  state.score = state.bankedScore;
  state.mode = "cleared";
  if (state.depth >= 5) sound.victoryChime();
  else sound.depthCleared();
}

function finishRun(won) {
  if (won) {
    state.mode = "won";
    const result = { time: Math.floor(state.totalTime), steps: state.totalSteps, score: state.score };
    if (!state.best || result.score > state.best.score) {
      state.best = result;
      saveBest();
    }
  } else {
    state.totalTime += state.elapsed;
    state.totalSteps += state.steps;
    state.mode = "lost";
    sound.tideLost();
  }
}

function tryStep(dir) {
  const { player } = state;
  if (!canStep(state.maze, player.x, player.y, dir)) {
    if (bumpCooldown <= 0) {
      sound.bumpWall();
      bumpCooldown = 0.35;
    }
    return false;
  }
  player.fromX = player.x;
  player.fromY = player.y;
  player.x += dir.dx;
  player.y += dir.dy;
  player.moveT = 0;
  player.moving = true;
  player.facing = dir;
  sound.footstep(sprintHeld && state.stamina > 0.05);
  return true;
}

function updatePlayer(dt) {
  const { player } = state;
  const sprinting = sprintHeld && state.stamina > 0.02;
  if (player.moveT < 1) {
    const speed = sprinting ? 6.6 : 4.3;
    player.moveT = Math.min(1, player.moveT + dt * speed);
    const t = player.moveT;
    const ease = t < 0.5 ? 2 * t * t : 1 - ((-2 * t + 2) ** 2) / 2;
    player.px = player.fromX + (player.x - player.fromX) * ease;
    player.py = player.fromY + (player.y - player.fromY) * ease;
    if (sprinting) state.stamina = Math.max(0, state.stamina - dt * 0.34);
    if (player.moveT >= 1) {
      player.px = player.x;
      player.py = player.y;
      player.moving = false;
      arriveAtCell();
    }
    return;
  }
  state.stamina = Math.min(1, state.stamina + dt * 0.22);
  const dir = heldDirs[heldDirs.length - 1];
  if (dir) tryStep(dir);
}

function wardenTouch() {
  state.tideLeft -= 20;
  state.graceT = 2.5;
  sound.wardenSting();
  showBanner("A warden snuffed your lantern — 20s of tide lost!", 3.5);
  const { player } = state;
  player.x = state.start.x;
  player.y = state.start.y;
  player.px = player.x;
  player.py = player.y;
  player.fromX = player.x;
  player.fromY = player.y;
  player.moveT = 1;
  player.moving = false;
  chartAround(player.x, player.y, 2);
  if (state.tideLeft <= 0) finishRun(false);
}

function update(dt) {
  if (state.bannerT > 0) state.bannerT -= dt;
  if (state.toastT > 0) state.toastT -= dt;
  if (bumpCooldown > 0) bumpCooldown -= dt;
  if (state.mode !== "playing") return;

  state.elapsed += dt;
  state.tideLeft -= dt;
  if (state.flareT > 0) state.flareT -= dt;
  if (state.echoT > 0) state.echoT -= dt;
  if (state.graceT > 0) state.graceT -= dt;
  if (state.tideLeft <= 0) {
    state.tideLeft = 0;
    finishRun(false);
    return;
  }

  updatePlayer(dt);
  if (state.mode !== "playing") return;

  const wardenSpeed = 2.45 + state.depth * 0.16;
  for (const warden of state.wardens) {
    updateWarden(warden, state.maze, state.player, dt, {
      speed: wardenSpeed,
      blinded: state.flareT > 0,
    });
    if (state.graceT <= 0 && wardenCaughtPlayer(warden, state.player)) {
      wardenTouch();
      break;
    }
  }
}

function dropChalk() {
  if (state.mode !== "playing") return;
  const { x, y } = state.player;
  const existing = state.chalkMarks.findIndex((m) => m.x === x && m.y === y);
  if (existing >= 0) {
    state.chalkMarks.splice(existing, 1);
    showToast("Chalk mark rubbed out");
    return;
  }
  if (state.chalk <= 0) {
    showToast("No chalk left — dead ends sometimes hold more");
    return;
  }
  state.chalk -= 1;
  state.chalkMarks.push({ x, y });
  sound.chalkMark();
}

function fireFlare() {
  if (state.mode !== "playing") return;
  if (state.flares <= 0) {
    showToast("No flares left");
    return;
  }
  state.flares -= 1;
  state.flareT = 4;
  chartAround(state.player.x, state.player.y, 5);
  sound.flareBurst();
  showToast("Flare lit — wardens are blinded, the map fills in");
}

function echoPing() {
  if (state.mode !== "playing") return;
  if (state.echoes <= 0) {
    showToast("No echo pings left — trust the map");
    return;
  }
  state.echoes -= 1;
  state.echoT = 2.6;
  sound.echoPing();
  showToast(state.shardsHeld >= state.config.shards ? "The echo points to the gate" : "The echo points to the nearest shard");
}

const KEY_DIRS = {
  ArrowUp: DIRS[0], KeyW: DIRS[0],
  ArrowRight: DIRS[1], KeyD: DIRS[1],
  ArrowDown: DIRS[2], KeyS: DIRS[2],
  ArrowLeft: DIRS[3], KeyA: DIRS[3],
};

function pressButton(id) {
  sound.ensureStarted();
  if (id === "play" || id === "again") newRun(Math.floor(Math.random() * 0xffffffff));
  else if (id === "help") state.mode = "help";
  else if (id === "resume") state.mode = state.maze && state.elapsed > 0 ? "playing" : "title";
  else if (id === "next") {
    if (state.depth >= 5) finishRun(true);
    else startDepth(state.depth + 1, true);
  }
}

window.addEventListener("keydown", (event) => {
  const dir = KEY_DIRS[event.code];
  if (dir || event.code === "Space" || event.code === "Tab") event.preventDefault();
  sound.ensureStarted();
  if (event.code === "ShiftLeft" || event.code === "ShiftRight") sprintHeld = true;
  if (dir && !heldDirs.includes(dir)) heldDirs.push(dir);

  if (event.repeat) return;
  if (event.code === "KeyM") {
    showToast(sound.toggleMute() ? "Sound off" : "Sound on");
    return;
  }
  if (state.mode === "title") {
    if (event.code === "Enter" || event.code === "Space") pressButton("play");
    if (event.code === "KeyH") state.mode = "help";
    return;
  }
  if (state.mode === "help" || state.mode === "paused") {
    if (["KeyH", "KeyP", "Escape", "Enter", "Space"].includes(event.code)) pressButton("resume");
    return;
  }
  if (state.mode === "cleared") {
    if (event.code === "Enter" || event.code === "Space") pressButton("next");
    return;
  }
  if (state.mode === "lost" || state.mode === "won") {
    if (event.code === "Enter" || event.code === "Space") pressButton("again");
    return;
  }
  // Playing.
  if (event.code === "Space") dropChalk();
  else if (event.code === "KeyF") fireFlare();
  else if (event.code === "KeyQ") echoPing();
  else if (event.code === "KeyP" || event.code === "Escape") state.mode = "paused";
  else if (event.code === "KeyH") state.mode = "help";
  else if (event.code === "KeyR") startDepth(state.depth, state.depth > 1);
  else if (event.code === "KeyN") newRun(Math.floor(Math.random() * 0xffffffff));
});

window.addEventListener("keyup", (event) => {
  if (event.code === "ShiftLeft" || event.code === "ShiftRight") sprintHeld = false;
  const dir = KEY_DIRS[event.code];
  if (dir) {
    const index = heldDirs.indexOf(dir);
    if (index >= 0) heldDirs.splice(index, 1);
  }
});

function canvasPoint(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((event.clientX - rect.left) / rect.width) * VIEW.width,
    y: ((event.clientY - rect.top) / rect.height) * VIEW.height,
  };
}

canvas.addEventListener("mousemove", (event) => {
  state.mouse = canvasPoint(event);
  const cam = cameraFor(state);
  const px = VIEW.playX + (state.player.px + 0.5 - cam.camX) * cam.cell;
  const py = VIEW.playY + (state.player.py + 0.5 - cam.camY) * cam.cell;
  state.aimAngle = Math.atan2(state.mouse.y - py, state.mouse.x - px);
});

canvas.addEventListener("click", (event) => {
  sound.ensureStarted();
  const point = canvasPoint(event);
  state.mouse = point;
  for (const button of getOverlayButtons(state)) {
    if (point.x >= button.x && point.x <= button.x + button.w
      && point.y >= button.y && point.y <= button.y + button.h) {
      pressButton(button.id);
      return;
    }
  }
  if (state.mode === "playing") dropChalk();
});

// --- Screenshot staging -------------------------------------------------
// ?shot=play|gate|deep|won&seed=N renders a deterministic mid-run state
// so screenshots are real frames of this code, staged for the camera.

function walkToward(target, maxSteps) {
  for (let i = 0; i < maxSteps; i += 1) {
    const dir = nextStepToward(state.maze, state.player.x, state.player.y, target.x, target.y);
    if (!dir) break;
    state.player.x += dir.dx;
    state.player.y += dir.dy;
    state.player.px = state.player.x;
    state.player.py = state.player.y;
    state.player.fromX = state.player.x;
    state.player.fromY = state.player.y;
    state.steps += 1;
    state.trail.push({ x: state.player.x, y: state.player.y });
    chartAround(state.player.x, state.player.y, 2);
  }
}

function stageShot() {
  const seed = Number(params.get("seed") || 20261212);
  state.seed = seed >>> 0;
  state.seedLabel = state.seed.toString(36).toUpperCase();
  if (shotMode === "title") {
    startDepth(1, false);
    state.mode = "title";
    return;
  }
  if (shotMode === "play") {
    startDepth(2, false);
    state.bankedScore = 1450;
    const shard = state.shards[0];
    walkToward(shard, 14);
    state.elapsed = 47;
    state.tideLeft = state.config.tide - 47;
    state.chalkMarks.push({ x: state.player.x, y: state.player.y });
    state.chalk = 9;
    showBanner("Depth 2: The Salt Galleries — find 2 ember shards", 99);
    refreshScore();
    return;
  }
  if (shotMode === "gate") {
    startDepth(2, false);
    state.bankedScore = 1450;
    for (const shard of state.shards) {
      walkToward(shard, 80);
      shard.taken = true;
      state.shardsHeld += 1;
      chartAround(shard.x, shard.y, 2);
    }
    // Stop two steps short of the gate so it glows in frame.
    for (let i = 0; i < 60; i += 1) {
      const dist = Math.abs(state.exit.x - state.player.x) + Math.abs(state.exit.y - state.player.y);
      if (dist <= 2) break;
      walkToward(state.exit, 1);
    }
    chartAround(state.exit.x, state.exit.y, 3);
    state.elapsed = 96;
    state.tideLeft = state.config.tide - 96;
    showBanner("The exit gate is open — run for the ◆ on your map!", 99);
    refreshScore();
    return;
  }
  if (shotMode === "deep") {
    startDepth(4, false);
    state.bankedScore = 5200;
    for (const shard of state.shards.slice(0, 2)) {
      walkToward(shard, 90);
      shard.taken = true;
      state.shardsHeld += 1;
    }
    walkToward(state.shards[2], 7);
    state.elapsed = 131;
    state.tideLeft = state.config.tide - 131;
    state.flareT = 3.2;
    state.flares = 1;
    chartAround(state.player.x, state.player.y, 5);
    // Bring a warden into the lantern light, hunting.
    if (state.wardens[0]) {
      const warden = state.wardens[0];
      let spot = { x: state.player.x, y: state.player.y };
      for (let i = 0; i < 4; i += 1) {
        const dir = nextStepToward(state.maze, spot.x, spot.y, state.exit.x, state.exit.y);
        if (!dir) break;
        spot = { x: spot.x + dir.dx, y: spot.y + dir.dy };
      }
      warden.x = spot.x; warden.y = spot.y;
      warden.px = spot.x; warden.py = spot.y;
      warden.fromX = spot.x; warden.fromY = spot.y;
      warden.hunting = true;
    }
    showBanner("Depth 4: The Ember Vaults — one shard left, wardens near", 99);
    refreshScore();
    return;
  }
  if (shotMode === "won") {
    startDepth(5, false);
    for (const shard of state.shards) {
      walkToward(shard, 120);
      shard.taken = true;
      state.shardsHeld += 1;
    }
    walkToward(state.exit, 120);
    state.elapsed = 168;
    state.tideLeft = state.config.tide - 168;
    state.bankedScore = 9840;
    state.score = 9840;
    state.totalTime = 612;
    state.totalSteps = 438;
    state.lastStars = 3;
    state.best = { time: 612, steps: 438, score: 9840 };
    state.bannerT = 0;
    state.mode = "won";
  }
}

if (shotMode) {
  stageShot();
} else {
  state.seed = Math.floor(Math.random() * 0xffffffff);
  state.seedLabel = state.seed.toString(36).toUpperCase();
  startDepth(1, false);
  state.mode = "title";
  state.bannerT = 0;
}

let lastStamp = performance.now();
function frame(stamp) {
  const dt = Math.min(0.05, (stamp - lastStamp) / 1000);
  lastStamp = stamp;
  if (!shotMode) update(dt);
  drawScene(ctx, state, stamp / 1000);
  window.requestAnimationFrame(frame);
}
window.requestAnimationFrame(frame);

// A small handle for automated play-testing.
window.__ninthLantern = { state, newRun, startDepth, formatTime };
