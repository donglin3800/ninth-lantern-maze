// Rendering for The Ninth Lantern: the flooded archive, the lantern
// light, the filling map and every overlay, drawn on one 1280x720 canvas.

export const VIEW = {
  width: 1280,
  height: 720,
  playX: 24,
  playY: 86,
  playW: 916,
  playH: 606,
  viewCols: 15,
  viewRows: 10,
  panelX: 964,
  panelW: 292,
};

const INK = "#f3e5c3";
const DIM = "rgba(243,229,195,0.66)";
const GOLD = "#ffb454";
const EMBER = "#ffd166";

export function formatTime(seconds) {
  const total = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${String(secs).padStart(2, "0")}`;
}

export function cameraFor(state) {
  const cell = Math.min(VIEW.playW / VIEW.viewCols, VIEW.playH / VIEW.viewRows);
  const viewW = VIEW.playW / cell;
  const viewH = VIEW.playH / cell;
  let camX = state.player.px + 0.5 - viewW / 2;
  let camY = state.player.py + 0.5 - viewH / 2;
  camX = Math.max(-0.9, Math.min(state.maze.cols - viewW + 0.9, camX));
  camY = Math.max(-1.3, Math.min(state.maze.rows - viewH + 0.9, camY));
  if (state.maze.cols <= viewW) camX = (state.maze.cols - viewW) / 2;
  if (state.maze.rows <= viewH) camY = (state.maze.rows - viewH) / 2;
  return { cell, camX, camY };
}

function toScreen(cam, x, y) {
  return {
    x: VIEW.playX + (x - cam.camX) * cam.cell,
    y: VIEW.playY + (y - cam.camY) * cam.cell,
  };
}

function roundedRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawFloor(ctx, state, cam) {
  const { maze } = state;
  for (let y = 0; y < maze.rows; y += 1) {
    for (let x = 0; x < maze.cols; x += 1) {
      const p = toScreen(cam, x, y);
      if (p.x + cam.cell < VIEW.playX || p.y + cam.cell < VIEW.playY) continue;
      if (p.x > VIEW.playX + VIEW.playW || p.y > VIEW.playY + VIEW.playH) continue;
      const explored = state.explored.has(`${x},${y}`);
      const checker = (x + y) % 2 === 0;
      ctx.fillStyle = explored
        ? checker ? "#1d4c43" : "#1a443c"
        : checker ? "#12332f" : "#102c29";
      ctx.fillRect(p.x, p.y, cam.cell + 1, cam.cell + 1);
      // Faint flooded sheen on explored stone.
      if (explored && (x * 7 + y * 13) % 5 === 0) {
        ctx.fillStyle = "rgba(120,200,190,0.07)";
        ctx.fillRect(p.x + 4, p.y + cam.cell - 9, cam.cell - 8, 4);
      }
    }
  }
}

function drawWalls(ctx, state, cam) {
  const { maze } = state;
  const thick = Math.max(7, cam.cell * 0.16);
  ctx.lineCap = "round";
  for (let y = 0; y < maze.rows; y += 1) {
    for (let x = 0; x < maze.cols; x += 1) {
      const cell = maze.cells[y * maze.cols + x];
      const p = toScreen(cam, x, y);
      if (p.x + cam.cell < VIEW.playX - thick || p.y + cam.cell < VIEW.playY - thick) continue;
      if (p.x > VIEW.playX + VIEW.playW + thick || p.y > VIEW.playY + VIEW.playH + thick) continue;
      const segments = [];
      if (cell.walls.n) segments.push([p.x, p.y, p.x + cam.cell, p.y]);
      if (cell.walls.w) segments.push([p.x, p.y, p.x, p.y + cam.cell]);
      if (x === maze.cols - 1 && cell.walls.e) segments.push([p.x + cam.cell, p.y, p.x + cam.cell, p.y + cam.cell]);
      if (y === maze.rows - 1 && cell.walls.s) segments.push([p.x, p.y + cam.cell, p.x + cam.cell, p.y + cam.cell]);
      for (const [x1, y1, x2, y2] of segments) {
        ctx.strokeStyle = "#0a1f1c";
        ctx.lineWidth = thick + 4;
        ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
        ctx.strokeStyle = "#2e6b57";
        ctx.lineWidth = thick;
        ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
        ctx.strokeStyle = "rgba(159,216,166,0.75)";
        ctx.lineWidth = Math.max(2, thick * 0.32);
        ctx.beginPath(); ctx.moveTo(x1, y1 - thick * 0.18); ctx.lineTo(x2, y2 - thick * 0.18); ctx.stroke();
      }
    }
  }
}

function drawChalkMarks(ctx, state, cam) {
  ctx.strokeStyle = "rgba(255,246,220,0.9)";
  ctx.lineWidth = 3;
  ctx.lineCap = "round";
  for (const mark of state.chalkMarks) {
    const p = toScreen(cam, mark.x + 0.5, mark.y + 0.5);
    const r = cam.cell * 0.16;
    ctx.beginPath();
    ctx.moveTo(p.x - r, p.y - r); ctx.lineTo(p.x + r, p.y + r);
    ctx.moveTo(p.x + r, p.y - r); ctx.lineTo(p.x - r, p.y + r);
    ctx.stroke();
  }
  // Faint breadcrumb trail of the last steps taken.
  ctx.fillStyle = "rgba(255,209,102,0.35)";
  for (const step of state.trail) {
    const p = toScreen(cam, step.x + 0.5, step.y + 0.5);
    ctx.beginPath();
    ctx.arc(p.x, p.y, 3, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawExitGate(ctx, state, cam, time) {
  const p = toScreen(cam, state.exit.x + 0.5, state.exit.y + 0.5);
  const unlocked = state.shardsHeld >= state.config.shards;
  const pulse = 0.5 + 0.5 * Math.sin(time * 3);
  const w = cam.cell * 0.72;
  const h = cam.cell * 0.86;
  const glow = ctx.createRadialGradient(p.x, p.y, 2, p.x, p.y, cam.cell * 1.5);
  glow.addColorStop(0, unlocked ? `rgba(255,190,90,${0.5 + pulse * 0.25})` : "rgba(140,170,190,0.28)");
  glow.addColorStop(1, "rgba(255,190,90,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(p.x - cam.cell * 1.5, p.y - cam.cell * 1.5, cam.cell * 3, cam.cell * 3);
  // Stone arch.
  ctx.fillStyle = unlocked ? "#8a5a24" : "#33565e";
  roundedRect(ctx, p.x - w / 2, p.y - h / 2, w, h, w / 2);
  ctx.fill();
  ctx.fillStyle = unlocked ? "#ffdf9e" : "#16282c";
  roundedRect(ctx, p.x - w / 2 + 7, p.y - h / 2 + 7, w - 14, h - 12, w / 2 - 6);
  ctx.fill();
  if (unlocked) {
    ctx.fillStyle = "rgba(255,255,240,0.85)";
    roundedRect(ctx, p.x - w / 2 + 14, p.y - h / 2 + 14, w - 28, h - 24, w / 2 - 12);
    ctx.fill();
  } else {
    // Ember sockets show how many shards the gate still wants.
    for (let i = 0; i < state.config.shards; i += 1) {
      const sx = p.x + (i - (state.config.shards - 1) / 2) * 16;
      ctx.fillStyle = i < state.shardsHeld ? EMBER : "rgba(255,209,102,0.22)";
      ctx.beginPath();
      ctx.moveTo(sx, p.y - 12);
      ctx.lineTo(sx + 6, p.y);
      ctx.lineTo(sx, p.y + 12);
      ctx.lineTo(sx - 6, p.y);
      ctx.closePath();
      ctx.fill();
    }
  }
  ctx.fillStyle = unlocked ? "#fff3d6" : DIM;
  ctx.font = "bold 13px Georgia, serif";
  ctx.textAlign = "center";
  ctx.fillText(unlocked ? "EXIT OPEN" : "EXIT GATE", p.x, p.y + h / 2 + 16);
}

function drawShardsAndSupplies(ctx, state, cam, time) {
  for (const shard of state.shards) {
    if (shard.taken) continue;
    const p = toScreen(cam, shard.x + 0.5, shard.y + 0.5);
    const bob = Math.sin(time * 2.6 + shard.x) * 3;
    const glow = ctx.createRadialGradient(p.x, p.y + bob, 1, p.x, p.y + bob, cam.cell * 0.75);
    glow.addColorStop(0, "rgba(255,190,80,0.55)");
    glow.addColorStop(1, "rgba(255,190,80,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(p.x - cam.cell * 0.75, p.y - cam.cell * 0.75 + bob, cam.cell * 1.5, cam.cell * 1.5);
    ctx.fillStyle = EMBER;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y - 15 + bob);
    ctx.lineTo(p.x + 9, p.y + bob);
    ctx.lineTo(p.x, p.y + 15 + bob);
    ctx.lineTo(p.x - 9, p.y + bob);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#fff7dd";
    ctx.beginPath();
    ctx.moveTo(p.x, p.y - 8 + bob);
    ctx.lineTo(p.x + 4, p.y + bob);
    ctx.lineTo(p.x, p.y + 8 + bob);
    ctx.lineTo(p.x - 4, p.y + bob);
    ctx.closePath();
    ctx.fill();
  }
  for (const supply of state.supplies) {
    if (supply.taken) continue;
    const p = toScreen(cam, supply.x + 0.5, supply.y + 0.5);
    ctx.fillStyle = supply.kind === "flare" ? "#ff8c5a" : "#e8e3d0";
    roundedRect(ctx, p.x - 10, p.y - 7, 20, 14, 4);
    ctx.fill();
    ctx.fillStyle = "#23302c";
    ctx.font = "bold 11px Georgia, serif";
    ctx.textAlign = "center";
    ctx.fillText(supply.kind === "flare" ? "F" : "✕", p.x, p.y + 4);
  }
}

function drawWardens(ctx, state, cam, time) {
  for (const warden of state.wardens) {
    const p = toScreen(cam, warden.px + 0.5, warden.py + 0.5);
    const sway = Math.sin(time * 2.2 + warden.seedPhase) * 2;
    const r = cam.cell * 0.3;
    // Hooded cloak.
    ctx.fillStyle = warden.hunting ? "#3d1f4e" : "#2a2340";
    ctx.beginPath();
    ctx.moveTo(p.x, p.y - r - 6 + sway * 0.3);
    ctx.quadraticCurveTo(p.x + r + 4, p.y - r * 0.2, p.x + r * 0.8, p.y + r + 8);
    ctx.quadraticCurveTo(p.x, p.y + r + 2, p.x - r * 0.8, p.y + r + 8);
    ctx.quadraticCurveTo(p.x - r - 4, p.y - r * 0.2, p.x, p.y - r - 6 + sway * 0.3);
    ctx.fill();
    ctx.strokeStyle = warden.hunting ? "rgba(255,90,90,0.8)" : "rgba(150,130,220,0.45)";
    ctx.lineWidth = 2;
    ctx.stroke();
    // Eyes: red when hunting, violet when patrolling.
    ctx.fillStyle = warden.hunting ? "#ff5a5a" : "#b9a7ff";
    for (const off of [-6, 6]) {
      ctx.beginPath();
      ctx.arc(p.x + off, p.y - r * 0.35 + sway * 0.3, warden.hunting ? 3.4 : 2.6, 0, Math.PI * 2);
      ctx.fill();
    }
    if (warden.hunting) {
      ctx.fillStyle = "#ffb3b3";
      ctx.font = "bold 15px Georgia, serif";
      ctx.textAlign = "center";
      ctx.fillText("!", p.x, p.y - r - 14);
    }
  }
}

function drawPlayer(ctx, state, cam, time) {
  const p = toScreen(cam, state.player.px + 0.5, state.player.py + 0.5);
  const bob = state.player.moving ? Math.sin(time * 11) * 2 : Math.sin(time * 2) * 1;
  const r = cam.cell * 0.27;
  // Cloak.
  ctx.fillStyle = "#f0d9a8";
  ctx.beginPath();
  ctx.moveTo(p.x, p.y - r - 8 + bob * 0.4);
  ctx.quadraticCurveTo(p.x + r + 5, p.y, p.x + r * 0.75, p.y + r + 9);
  ctx.quadraticCurveTo(p.x, p.y + r + 3, p.x - r * 0.75, p.y + r + 9);
  ctx.quadraticCurveTo(p.x - r - 5, p.y, p.x, p.y - r - 8 + bob * 0.4);
  ctx.fill();
  ctx.fillStyle = "#b4652f";
  ctx.beginPath();
  ctx.arc(p.x, p.y - r * 0.55 + bob * 0.4, r * 0.52, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#ffe9c4";
  ctx.beginPath();
  ctx.arc(p.x, p.y - r * 0.45 + bob * 0.4, r * 0.34, 0, Math.PI * 2);
  ctx.fill();
  // The lantern, held toward the mouse aim.
  const aim = state.aimAngle;
  const lx = p.x + Math.cos(aim) * (r + 9);
  const ly = p.y + Math.sin(aim) * (r + 9) + bob * 0.5;
  ctx.strokeStyle = "#6b4a22";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(p.x, p.y + 2);
  ctx.lineTo(lx, ly - 7);
  ctx.stroke();
  ctx.fillStyle = "#3a2c18";
  roundedRect(ctx, lx - 7, ly - 8, 14, 17, 3);
  ctx.fill();
  const flicker = 0.85 + 0.15 * Math.sin(time * 13) * Math.sin(time * 7.3);
  ctx.fillStyle = `rgba(255,214,120,${flicker})`;
  roundedRect(ctx, lx - 4.5, ly - 5, 9, 11, 2);
  ctx.fill();
  return { x: lx, y: ly };
}

function drawDarkness(ctx, state, cam, lanternPoint) {
  const radius = state.lanternRadius * cam.cell * (state.flareT > 0 ? 1.9 : 1);
  const grad = ctx.createRadialGradient(lanternPoint.x, lanternPoint.y, radius * 0.25, lanternPoint.x, lanternPoint.y, radius);
  grad.addColorStop(0, "rgba(3,12,14,0)");
  grad.addColorStop(0.55, "rgba(3,12,14,0.10)");
  grad.addColorStop(1, "rgba(2,9,12,0.80)");
  ctx.save();
  ctx.beginPath();
  ctx.rect(VIEW.playX, VIEW.playY, VIEW.playW, VIEW.playH);
  ctx.clip();
  ctx.fillStyle = grad;
  ctx.fillRect(VIEW.playX, VIEW.playY, VIEW.playW, VIEW.playH);
  // Warm pool of light at the centre.
  const warm = ctx.createRadialGradient(lanternPoint.x, lanternPoint.y, 4, lanternPoint.x, lanternPoint.y, radius * 0.8);
  warm.addColorStop(0, "rgba(255,176,84,0.20)");
  warm.addColorStop(1, "rgba(255,176,84,0)");
  ctx.fillStyle = warm;
  ctx.fillRect(VIEW.playX, VIEW.playY, VIEW.playW, VIEW.playH);
  ctx.restore();
}

function drawEchoArrow(ctx, state, cam) {
  if (state.echoT <= 0) return;
  const p = toScreen(cam, state.player.px + 0.5, state.player.py + 0.5);
  const target = state.shardsHeld >= state.config.shards
    ? state.exit
    : state.shards.find((s) => !s.taken) || state.exit;
  const angle = Math.atan2(target.y - state.player.py, target.x - state.player.px);
  const alpha = Math.min(1, state.echoT);
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(angle);
  ctx.fillStyle = `rgba(140,230,220,${0.9 * alpha})`;
  ctx.beginPath();
  ctx.moveTo(46, 0);
  ctx.lineTo(28, -9);
  ctx.lineTo(32, 0);
  ctx.lineTo(28, 9);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function panelBox(ctx, x, y, w, h) {
  ctx.fillStyle = "rgba(8,32,30,0.92)";
  roundedRect(ctx, x, y, w, h, 12);
  ctx.fill();
  ctx.strokeStyle = "rgba(255,205,140,0.28)";
  ctx.lineWidth = 1;
  ctx.stroke();
}

function drawMinimap(ctx, state) {
  const x = VIEW.panelX;
  const y = VIEW.playY;
  const w = VIEW.panelW;
  const mapH = 252;
  panelBox(ctx, x, y, w, mapH + 58);
  ctx.fillStyle = INK;
  ctx.font = "bold 17px Georgia, serif";
  ctx.textAlign = "left";
  ctx.fillText("MAP — fills as you walk", x + 16, y + 28);
  const exploredPct = Math.round((state.explored.size / (state.maze.cols * state.maze.rows)) * 100);
  ctx.fillStyle = DIM;
  ctx.font = "14px Georgia, serif";
  ctx.fillText(`${exploredPct}% charted · seed ${state.seedLabel}`, x + 16, y + 50);

  const mapX = x + 16;
  const mapY = y + 62;
  const mapW = w - 32;
  const cellW = mapW / state.maze.cols;
  const cellH = mapH / state.maze.rows;
  const cell = Math.min(cellW, cellH);
  const ox = mapX + (mapW - cell * state.maze.cols) / 2;
  const oy = mapY + (mapH - cell * state.maze.rows) / 2;
  ctx.fillStyle = "#061716";
  ctx.fillRect(ox - 4, oy - 4, cell * state.maze.cols + 8, cell * state.maze.rows + 8);
  for (let cy = 0; cy < state.maze.rows; cy += 1) {
    for (let cx = 0; cx < state.maze.cols; cx += 1) {
      if (!state.explored.has(`${cx},${cy}`)) continue;
      const mazeCell = state.maze.cells[cy * state.maze.cols + cx];
      ctx.fillStyle = "#2b6a5c";
      ctx.fillRect(ox + cx * cell, oy + cy * cell, cell, cell);
      ctx.strokeStyle = "rgba(6,23,22,0.9)";
      ctx.lineWidth = Math.max(1, cell * 0.14);
      ctx.beginPath();
      if (mazeCell.walls.n) { ctx.moveTo(ox + cx * cell, oy + cy * cell); ctx.lineTo(ox + (cx + 1) * cell, oy + cy * cell); }
      if (mazeCell.walls.w) { ctx.moveTo(ox + cx * cell, oy + cy * cell); ctx.lineTo(ox + cx * cell, oy + (cy + 1) * cell); }
      if (cx === state.maze.cols - 1 && mazeCell.walls.e) { ctx.moveTo(ox + (cx + 1) * cell, oy + cy * cell); ctx.lineTo(ox + (cx + 1) * cell, oy + (cy + 1) * cell); }
      if (cy === state.maze.rows - 1 && mazeCell.walls.s) { ctx.moveTo(ox + cx * cell, oy + (cy + 1) * cell); ctx.lineTo(ox + (cx + 1) * cell, oy + (cy + 1) * cell); }
      ctx.stroke();
    }
  }
  // Chalk marks, shards seen, the gate once charted, wardens in sight.
  ctx.fillStyle = "#fff6dc";
  for (const mark of state.chalkMarks) {
    ctx.fillRect(ox + (mark.x + 0.35) * cell, oy + (mark.y + 0.35) * cell, cell * 0.3, cell * 0.3);
  }
  ctx.fillStyle = EMBER;
  for (const shard of state.shards) {
    if (shard.taken || !state.explored.has(`${shard.x},${shard.y}`)) continue;
    ctx.beginPath();
    ctx.arc(ox + (shard.x + 0.5) * cell, oy + (shard.y + 0.5) * cell, Math.max(2.5, cell * 0.22), 0, Math.PI * 2);
    ctx.fill();
  }
  if (state.explored.has(`${state.exit.x},${state.exit.y}`) || state.shardsHeld >= state.config.shards) {
    ctx.fillStyle = GOLD;
    ctx.font = `bold ${Math.max(11, cell * 0.8)}px Georgia, serif`;
    ctx.textAlign = "center";
    ctx.fillText("◆", ox + (state.exit.x + 0.5) * cell, oy + (state.exit.y + 0.78) * cell);
  }
  ctx.fillStyle = "#ff7a7a";
  for (const warden of state.wardens) {
    if (!warden.hunting) continue;
    ctx.beginPath();
    ctx.arc(ox + (warden.px + 0.5) * cell, oy + (warden.py + 0.5) * cell, Math.max(2.5, cell * 0.2), 0, Math.PI * 2);
    ctx.fill();
  }
  // Player.
  const px = ox + (state.player.px + 0.5) * cell;
  const py = oy + (state.player.py + 0.5) * cell;
  ctx.fillStyle = "#fff3d6";
  ctx.beginPath();
  ctx.arc(px, py, Math.max(3.5, cell * 0.3), 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 2;
  ctx.stroke();
}

function drawSidePanel(ctx, state) {
  const x = VIEW.panelX;
  const y = VIEW.playY + 326;
  const w = VIEW.panelW;
  panelBox(ctx, x, y, w, VIEW.playH - 326);
  ctx.textAlign = "left";
  ctx.fillStyle = INK;
  ctx.font = "bold 17px Georgia, serif";
  ctx.fillText("TOOLS", x + 16, y + 30);
  ctx.font = "15px Georgia, serif";
  const rows = [
    [`✕  Chalk marks`, `${state.chalk} left`, "Space / click"],
    [`✦  Flares`, `${state.flares} left`, "F — blinds wardens"],
    [`◎  Echo pings`, `${state.echoes} left`, "Q — points the way"],
    [`»  Sprint`, state.stamina > 0.25 ? "ready" : "winded", "hold Shift"],
  ];
  rows.forEach(([label, value, hint], i) => {
    const ry = y + 62 + i * 34;
    ctx.fillStyle = INK;
    ctx.fillText(label, x + 16, ry);
    ctx.fillStyle = GOLD;
    ctx.textAlign = "right";
    ctx.fillText(value, x + w - 16, ry);
    ctx.textAlign = "left";
    ctx.fillStyle = DIM;
    ctx.font = "12.5px Georgia, serif";
    ctx.fillText(hint, x + 38, ry + 15);
    ctx.font = "15px Georgia, serif";
  });
  // Stamina bar.
  const barY = y + 62 + rows.length * 34 + 6;
  ctx.fillStyle = "rgba(255,255,255,0.12)";
  roundedRect(ctx, x + 16, barY, w - 32, 8, 4);
  ctx.fill();
  ctx.fillStyle = state.stamina > 0.25 ? "#9fd8a6" : "#e08a5a";
  roundedRect(ctx, x + 16, barY, (w - 32) * Math.max(0, state.stamina), 8, 4);
  ctx.fill();
  ctx.fillStyle = DIM;
  ctx.font = "13px Georgia, serif";
  ctx.fillText("WASD / arrows move · P pause · R restart", x + 16, barY + 30);
  ctx.fillText("H help · M sound · N new maze", x + 16, barY + 50);
}

function drawTopBar(ctx, state) {
  ctx.textAlign = "left";
  ctx.fillStyle = INK;
  ctx.font = "bold 26px Georgia, serif";
  ctx.fillText("THE NINTH LANTERN", VIEW.playX, 40);
  ctx.fillStyle = DIM;
  ctx.font = "15px Georgia, serif";
  ctx.fillText(`Depth ${state.depth} of 5 — ${state.config.name}`, VIEW.playX, 64);

  const stats = [
    ["TIME", formatTime(state.elapsed)],
    ["STEPS", String(state.steps)],
    ["SHARDS", `${state.shardsHeld} / ${state.config.shards}`],
    ["SCORE", String(state.score)],
  ];
  let sx = 430;
  for (const [label, value] of stats) {
    ctx.fillStyle = DIM;
    ctx.font = "12px Georgia, serif";
    ctx.fillText(label, sx, 32);
    ctx.fillStyle = label === "SHARDS" && state.shardsHeld >= state.config.shards ? EMBER : INK;
    ctx.font = "bold 24px Georgia, serif";
    ctx.fillText(value, sx, 60);
    sx += label === "STEPS" ? 118 : 132;
  }
  // Tide bar: the run's clock, draining.
  const tideX = VIEW.panelX;
  const tideW = VIEW.panelW;
  ctx.fillStyle = DIM;
  ctx.font = "12px Georgia, serif";
  ctx.fillText("TIDE — reach the gate before it floods", tideX, 32);
  ctx.fillStyle = "rgba(255,255,255,0.12)";
  roundedRect(ctx, tideX, 40, tideW, 16, 8);
  ctx.fill();
  const frac = Math.max(0, state.tideLeft / state.config.tide);
  const tideGrad = ctx.createLinearGradient(tideX, 0, tideX + tideW, 0);
  tideGrad.addColorStop(0, frac < 0.25 ? "#e05a4e" : "#3fa7a0");
  tideGrad.addColorStop(1, frac < 0.25 ? "#ffb454" : "#7fd8c9");
  ctx.fillStyle = tideGrad;
  if (frac > 0) {
    roundedRect(ctx, tideX, 40, tideW * frac, 16, 8);
    ctx.fill();
  }
  ctx.fillStyle = INK;
  ctx.font = "bold 14px Georgia, serif";
  ctx.textAlign = "right";
  ctx.fillText(formatTime(state.tideLeft), tideX + tideW, 74);
  ctx.textAlign = "left";
}

function drawObjective(ctx, state) {
  if (!state.banner || state.bannerT <= 0) return;
  const alpha = Math.min(1, state.bannerT);
  ctx.save();
  ctx.globalAlpha = alpha;
  const w = 560;
  const x = VIEW.playX + (VIEW.playW - w) / 2;
  const y = VIEW.playY + 16;
  ctx.fillStyle = "rgba(6,26,24,0.88)";
  roundedRect(ctx, x, y, w, 46, 10);
  ctx.fill();
  ctx.strokeStyle = "rgba(255,205,140,0.45)";
  ctx.stroke();
  ctx.fillStyle = INK;
  ctx.font = "bold 18px Georgia, serif";
  ctx.textAlign = "center";
  ctx.fillText(state.banner, x + w / 2, y + 30);
  ctx.restore();
}

function drawToast(ctx, state) {
  if (!state.toast || state.toastT <= 0) return;
  ctx.save();
  ctx.globalAlpha = Math.min(1, state.toastT);
  ctx.fillStyle = "rgba(6,26,24,0.9)";
  const w = 440;
  const x = VIEW.playX + (VIEW.playW - w) / 2;
  const y = VIEW.playY + VIEW.playH - 58;
  roundedRect(ctx, x, y, w, 42, 10);
  ctx.fill();
  ctx.strokeStyle = "rgba(255,205,140,0.4)";
  ctx.stroke();
  ctx.fillStyle = EMBER;
  ctx.font = "bold 17px Georgia, serif";
  ctx.textAlign = "center";
  ctx.fillText(state.toast, x + w / 2, y + 28);
  ctx.restore();
}

export function getOverlayButtons(state) {
  const cx = VIEW.width / 2;
  if (state.mode === "title") {
    return [
      { id: "play", label: "▶  Light the lantern", x: cx - 170, y: 470, w: 340, h: 58 },
      { id: "help", label: "How to play", x: cx - 170, y: 542, w: 340, h: 46 },
    ];
  }
  if (state.mode === "cleared") {
    return [{ id: "next", label: state.depth >= 5 ? "See the dawn" : "Descend deeper  ▼", x: cx - 170, y: 500, w: 340, h: 56 }];
  }
  if (state.mode === "lost" || state.mode === "won") {
    return [{ id: "again", label: "↻  Run it again", x: cx - 170, y: 520, w: 340, h: 56 }];
  }
  if (state.mode === "paused" || state.mode === "help") {
    return [{ id: "resume", label: "Back to the maze", x: cx - 170, y: 560, w: 340, h: 52 }];
  }
  return [];
}

function drawButtons(ctx, state) {
  for (const button of getOverlayButtons(state)) {
    const hover = state.mouse.x >= button.x && state.mouse.x <= button.x + button.w
      && state.mouse.y >= button.y && state.mouse.y <= button.y + button.h;
    ctx.fillStyle = hover ? "#c97b2d" : "#a86424";
    roundedRect(ctx, button.x, button.y, button.w, button.h, 12);
    ctx.fill();
    ctx.strokeStyle = "rgba(255,230,180,0.7)";
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = "#fff7e6";
    ctx.font = "bold 21px Georgia, serif";
    ctx.textAlign = "center";
    ctx.fillText(button.label, button.x + button.w / 2, button.y + button.h / 2 + 7);
  }
}

function dimScreen(ctx, alpha) {
  ctx.fillStyle = `rgba(3,14,13,${alpha})`;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
}

function drawTitle(ctx, state, time) {
  dimScreen(ctx, 0.55);
  const cx = VIEW.width / 2;
  ctx.textAlign = "center";
  ctx.fillStyle = GOLD;
  ctx.font = "bold 20px Georgia, serif";
  ctx.fillText("· A MAZE OF TIDE AND EMBER ·", cx, 150);
  ctx.fillStyle = INK;
  ctx.font = "bold 84px Georgia, serif";
  ctx.fillText("The Ninth Lantern", cx, 238);
  ctx.fillStyle = DIM;
  ctx.font = "21px Georgia, serif";
  ctx.fillText("Eight lanterns drowned in the flooded archive. Yours is the ninth.", cx, 282);
  ctx.fillText("Gather the ember shards, chart the map as you walk, and reach", cx, 314);
  ctx.fillText("the exit gate before the tide takes the corridors back.", cx, 346);
  // Lantern emblem with a flickering flame.
  const flicker = 0.85 + 0.15 * Math.sin(time * 11) * Math.sin(time * 6.1);
  const glow = ctx.createRadialGradient(cx, 408, 4, cx, 408, 90);
  glow.addColorStop(0, `rgba(255,190,90,${0.55 * flicker})`);
  glow.addColorStop(1, "rgba(255,190,90,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(cx - 90, 318, 180, 180);
  ctx.fillStyle = "#3a2c18";
  roundedRect(ctx, cx - 17, 384, 34, 48, 6);
  ctx.fill();
  ctx.fillStyle = `rgba(255,214,120,${flicker})`;
  roundedRect(ctx, cx - 11, 392, 22, 32, 4);
  ctx.fill();
  ctx.strokeStyle = "#6b4a22";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(cx, 384, 13, Math.PI, 0);
  ctx.stroke();
  ctx.fillStyle = DIM;
  ctx.font = "16px Georgia, serif";
  ctx.fillText("5 depths · wardens hunt your light · every run timed and counted", cx, 612);
  if (state.best) {
    ctx.fillStyle = EMBER;
    ctx.fillText(`Best escape: ${formatTime(state.best.time)} · ${state.best.steps} steps · score ${state.best.score}`, cx, 640);
  }
  drawButtons(ctx, state);
}

function drawHelp(ctx, state) {
  dimScreen(ctx, 0.78);
  const cx = VIEW.width / 2;
  ctx.textAlign = "center";
  ctx.fillStyle = INK;
  ctx.font = "bold 44px Georgia, serif";
  ctx.fillText("How to play", cx, 120);
  const lines = [
    ["Move", "WASD or arrow keys — hold to keep walking"],
    ["Aim", "Mouse aims the lantern; click to chalk a mark"],
    ["Goal", "Collect every ember shard, then reach the exit gate"],
    ["Map", "The chart fills in as you walk; ◆ is the gate"],
    ["Tide", "The bar drains — flood means the run is lost"],
    ["Wardens", "They hunt inside your light; a touch costs 20s of tide"],
    ["Tools", "Space chalk · F flare (blinds wardens) · Q echo ping"],
    ["Sprint", "Hold Shift — fast, but stamina runs out"],
    ["Depths", "Five mazes, larger and darker, more wardens"],
  ];
  ctx.font = "19px Georgia, serif";
  lines.forEach(([key, text], i) => {
    const y = 178 + i * 40;
    ctx.textAlign = "right";
    ctx.fillStyle = GOLD;
    ctx.fillText(key, cx - 24, y);
    ctx.textAlign = "left";
    ctx.fillStyle = INK;
    ctx.fillText(text, cx + 4, y);
  });
  drawButtons(ctx, state);
}

function starRow(ctx, cx, y, stars) {
  ctx.font = "44px Georgia, serif";
  ctx.textAlign = "center";
  for (let i = 0; i < 3; i += 1) {
    ctx.fillStyle = i < stars ? EMBER : "rgba(243,229,195,0.25)";
    ctx.fillText("★", cx + (i - 1) * 58, y);
  }
}

function drawCleared(ctx, state) {
  dimScreen(ctx, 0.62);
  const cx = VIEW.width / 2;
  ctx.textAlign = "center";
  ctx.fillStyle = GOLD;
  ctx.font = "bold 20px Georgia, serif";
  ctx.fillText(`DEPTH ${state.depth} CLEARED`, cx, 190);
  ctx.fillStyle = INK;
  ctx.font = "bold 58px Georgia, serif";
  ctx.fillText(state.depth >= 5 ? "The gate opens on dawn" : "Through the gate", cx, 258);
  starRow(ctx, cx, 330, state.lastStars);
  ctx.fillStyle = DIM;
  ctx.font = "21px Georgia, serif";
  ctx.fillText(`Time ${formatTime(state.elapsed)} · Steps ${state.steps} · Charted ${Math.round((state.explored.size / (state.maze.cols * state.maze.rows)) * 100)}%`, cx, 392);
  ctx.fillText(`Tide to spare ${formatTime(state.tideLeft)} · Score ${state.score}`, cx, 428);
  drawButtons(ctx, state);
}

function drawEnd(ctx, state) {
  dimScreen(ctx, 0.68);
  const cx = VIEW.width / 2;
  const won = state.mode === "won";
  ctx.textAlign = "center";
  ctx.fillStyle = won ? GOLD : "#e08a7a";
  ctx.font = "bold 20px Georgia, serif";
  ctx.fillText(won ? "ALL FIVE DEPTHS ESCAPED" : "THE TIDE TOOK THE LANTERN", cx, 180);
  ctx.fillStyle = INK;
  ctx.font = "bold 62px Georgia, serif";
  ctx.fillText(won ? "You carried the light out" : "The archive floods again", cx, 252);
  if (won) starRow(ctx, cx, 326, state.lastStars);
  ctx.fillStyle = DIM;
  ctx.font = "21px Georgia, serif";
  ctx.fillText(`Total time ${formatTime(state.totalTime)} · Total steps ${state.totalSteps}`, cx, 392);
  ctx.fillText(`Final score ${state.score}${state.best ? ` · Best ${formatTime(state.best.time)} / ${state.best.score}` : ""}`, cx, 430);
  ctx.font = "17px Georgia, serif";
  ctx.fillText(won ? "Press Enter or click to run a fresh set of mazes." : "Press Enter or click to light the lantern again.", cx, 472);
  drawButtons(ctx, state);
}

function drawPaused(ctx, state) {
  dimScreen(ctx, 0.6);
  const cx = VIEW.width / 2;
  ctx.textAlign = "center";
  ctx.fillStyle = INK;
  ctx.font = "bold 54px Georgia, serif";
  ctx.fillText("Paused", cx, 300);
  ctx.fillStyle = DIM;
  ctx.font = "20px Georgia, serif";
  ctx.fillText("The tide holds its breath. Press P or Esc to continue.", cx, 348);
  drawButtons(ctx, state);
}

export function drawScene(ctx, state, time) {
  ctx.fillStyle = "#071918";
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const cam = cameraFor(state);
  ctx.save();
  ctx.beginPath();
  ctx.rect(VIEW.playX, VIEW.playY, VIEW.playW, VIEW.playH);
  ctx.clip();
  ctx.fillStyle = "#0a2421";
  ctx.fillRect(VIEW.playX, VIEW.playY, VIEW.playW, VIEW.playH);
  drawFloor(ctx, state, cam);
  drawChalkMarks(ctx, state, cam);
  drawExitGate(ctx, state, cam, time);
  drawShardsAndSupplies(ctx, state, cam, time);
  drawWalls(ctx, state, cam);
  drawWardens(ctx, state, cam, time);
  const lanternPoint = drawPlayer(ctx, state, cam, time);
  drawDarkness(ctx, state, cam, lanternPoint);
  drawEchoArrow(ctx, state, cam);
  ctx.restore();
  ctx.strokeStyle = "rgba(255,205,140,0.3)";
  ctx.lineWidth = 1;
  roundedRect(ctx, VIEW.playX, VIEW.playY, VIEW.playW, VIEW.playH, 12);
  ctx.stroke();

  drawTopBar(ctx, state);
  drawMinimap(ctx, state);
  drawSidePanel(ctx, state);
  drawObjective(ctx, state);
  drawToast(ctx, state);

  if (state.mode === "title") drawTitle(ctx, state, time);
  else if (state.mode === "help") drawHelp(ctx, state);
  else if (state.mode === "paused") drawPaused(ctx, state);
  else if (state.mode === "cleared") drawCleared(ctx, state);
  else if (state.mode === "lost" || state.mode === "won") drawEnd(ctx, state);
}
