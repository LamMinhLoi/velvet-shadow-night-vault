import { LEVELS } from "./levels.js";
import { SoundBank } from "./audio.js";

const W = 1280, H = 720;
const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const statusEl = document.getElementById("status");
const sound = new SoundBank();
const params = new URLSearchParams(location.search);
const SHOT = params.get("shot");

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const angDiff = (a, b) => {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
};
function segRect(x1, y1, x2, y2, r) {
  // Segment vs AABB via slab clipping.
  let t0 = 0, t1 = 1;
  const dx = x2 - x1, dy = y2 - y1;
  const slabs = [[-dx, x1 - r[0]], [dx, r[0] + r[2] - x1], [-dy, y1 - r[1]], [dy, r[1] + r[3] - y1]];
  for (const [p, q] of slabs) {
    if (p === 0) { if (q < 0) return false; }
    else {
      const t = q / p;
      if (p < 0) { if (t > t1) return false; if (t > t0) t0 = t; }
      else { if (t < t0) return false; if (t < t1) t1 = t; }
    }
  }
  return t0 < t1 && t1 > 0.02 && t0 < 0.98;
}
function circleRect(x, y, rad, r) {
  const cx = clamp(x, r[0], r[0] + r[2]);
  const cy = clamp(y, r[1], r[1] + r[3]);
  return Math.hypot(x - cx, y - cy) < rad;
}

const keys = new Set();
const mouse = { x: W / 2, y: H / 2 };
let view = { scale: 1, ox: 0, oy: 0 };
function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(innerWidth * dpr);
  canvas.height = Math.round(innerHeight * dpr);
  view.scale = Math.min(canvas.width / W, canvas.height / H);
  view.ox = (canvas.width - W * view.scale) / 2;
  view.oy = (canvas.height - H * view.scale) / 2;
}
addEventListener("resize", resize);
resize();

const game = {
  mode: "title", levelIndex: 0, level: null, player: null, guards: [],
  detection: 0, hasKey: false, decoys: 0, coins: [], particles: [],
  time: 0, levelTime: 0, totalTime: 0, catches: 0, message: "", messageT: 0,
  shake: 0, stepT: 0, seenBy: null,
};

function loadLevel(i) {
  const L = LEVELS[i];
  game.levelIndex = i;
  game.level = L;
  game.player = { x: L.player[0], y: L.player[1], r: 15, angle: -Math.PI / 2, moving: false, sneak: false };
  game.guards = L.guards.map((g) => ({
    x: g.path[0][0], y: g.path[0][1], r: 16, path: g.path, wp: 1, speed: g.speed,
    angle: Math.atan2(g.path[1][1] - g.path[0][1], g.path[1][0] - g.path[0][0]),
    state: "patrol", wait: 0, target: null, alert: 0, pauseAtEnd: 0,
  }));
  game.detection = 0;
  game.hasKey = false;
  game.decoys = L.decoys;
  game.coins = [];
  game.levelTime = 0;
  game.seenBy = null;
  say(`Level ${i + 1}: ${L.name}. ${L.brief}`);
}
function say(text) {
  game.message = text;
  game.messageT = 4.5;
  statusEl.textContent = text;
}
function blockers() {
  return [...game.level.walls, ...game.level.crates];
}
function canStand(x, y, r) {
  if (x < 46 + r || x > W - 46 - r || y < 46 + r || y > H - 46 - r) return false;
  return !blockers().some((b) => circleRect(x, y, r, b));
}
function lineOfSight(a, b) {
  return !blockers().some((r) => segRect(a.x, a.y, b.x, b.y, r));
}

function startGame() {
  game.totalTime = 0;
  game.catches = 0;
  loadLevel(0);
  game.mode = "play";
  sound.ensure();
}
function throwCoin() {
  if (game.mode !== "play" || game.decoys <= 0) return;
  const p = game.player;
  const a = Math.atan2(mouse.y - p.y, mouse.x - p.x);
  const d = clamp(Math.hypot(mouse.x - p.x, mouse.y - p.y), 90, 330);
  let tx = p.x + Math.cos(a) * d, ty = p.y + Math.sin(a) * d;
  tx = clamp(tx, 60, W - 60); ty = clamp(ty, 60, H - 60);
  game.decoys--;
  game.coins.push({ x: p.x, y: p.y, tx, ty, t: 0, landed: false, ring: 0 });
  sound.coin();
}

addEventListener("keydown", (e) => {
  const k = e.key.toLowerCase();
  keys.add(k);
  if (["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(k)) e.preventDefault();
  sound.ensure();
  if (k === "m") say(sound.toggleMute() ? "Sound off" : "Sound on");
  if (game.mode === "title" && (k === "enter" || k === " ")) startGame();
  else if (game.mode === "play") {
    if (k === " ") throwCoin();
    if (k === "p" || k === "escape") game.mode = "pause";
    if (k === "r") loadLevel(game.levelIndex);
  } else if (game.mode === "pause" && (k === "p" || k === "escape" || k === "enter")) game.mode = "play";
  else if ((game.mode === "caught" || game.mode === "clear") && (k === "enter" || k === " ")) {
    if (game.mode === "caught") { loadLevel(game.levelIndex); game.mode = "play"; }
    else if (game.levelIndex + 1 < LEVELS.length) { loadLevel(game.levelIndex + 1); game.mode = "play"; }
    else game.mode = "victory";
  } else if (game.mode === "victory" && (k === "enter" || k === " ")) startGame();
});
addEventListener("keyup", (e) => keys.delete(e.key.toLowerCase()));
canvas.addEventListener("mousemove", (e) => {
  const rect = canvas.getBoundingClientRect();
  const dpr = canvas.width / rect.width;
  mouse.x = ((e.clientX - rect.left) * dpr - view.ox) / view.scale;
  mouse.y = ((e.clientY - rect.top) * dpr - view.oy) / view.scale;
});
canvas.addEventListener("mousedown", () => {
  sound.ensure();
  if (game.mode === "title" || game.mode === "victory") startGame();
  else if (game.mode === "play") throwCoin();
});

function updateGuard(g, dt) {
  let tx, ty, speed = g.speed;
  if (g.state === "investigate" && g.target) {
    tx = g.target.x; ty = g.target.y; speed = g.speed * 1.45;
    if (Math.hypot(tx - g.x, ty - g.y) < 14) {
      g.wait += dt;
      g.angle += dt * 1.7;
      if (g.wait > 2.2) { g.state = "patrol"; g.target = null; g.wait = 0; }
      return;
    }
  } else {
    const wp = g.path[g.wp % g.path.length];
    tx = wp[0]; ty = wp[1];
    if (Math.hypot(tx - g.x, ty - g.y) < 10) {
      g.pauseAtEnd += dt;
      g.angle += Math.sin(game.time * 1.4 + g.x) * dt * 0.7;
      if (g.pauseAtEnd > 0.9) { g.wp = (g.wp + 1) % g.path.length; g.pauseAtEnd = 0; }
      return;
    }
  }
  const desired = Math.atan2(ty - g.y, tx - g.x);
  g.angle += clamp(angDiff(desired, g.angle), -2.6 * dt, 2.6 * dt);
  const nx = g.x + Math.cos(g.angle) * speed * dt;
  const ny = g.y + Math.sin(g.angle) * speed * dt;
  if (canStand(nx, g.y, g.r)) g.x = nx;
  if (canStand(g.x, ny, g.r)) g.y = ny;
}

function update(dt) {
  game.time += dt;
  if (game.messageT > 0) game.messageT -= dt;
  game.shake = Math.max(0, game.shake - dt * 22);
  for (const pt of game.particles) {
    pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.life -= dt;
  }
  game.particles = game.particles.filter((p) => p.life > 0);
  if (game.mode !== "play") return;
  game.levelTime += dt;
  game.totalTime += dt;
  const p = game.player;
  let dx = 0, dy = 0;
  if (keys.has("a") || keys.has("arrowleft")) dx -= 1;
  if (keys.has("d") || keys.has("arrowright")) dx += 1;
  if (keys.has("w") || keys.has("arrowup")) dy -= 1;
  if (keys.has("s") || keys.has("arrowdown")) dy += 1;
  p.sneak = keys.has("shift");
  p.moving = dx !== 0 || dy !== 0;
  if (p.moving) {
    const len = Math.hypot(dx, dy);
    const speed = p.sneak ? 108 : 196;
    p.angle = Math.atan2(dy, dx);
    const nx = p.x + (dx / len) * speed * dt;
    const ny = p.y + (dy / len) * speed * dt;
    if (canStand(nx, p.y, p.r)) p.x = nx;
    if (canStand(p.x, ny, p.r)) p.y = ny;
    game.stepT -= dt;
    if (game.stepT <= 0) { sound.step(p.sneak); game.stepT = p.sneak ? 0.42 : 0.26; }
    if (Math.random() < 0.25) spawnDust(p.x, p.y + 12);
  }

  for (const coin of game.coins) {
    if (!coin.landed) {
      coin.t += dt * 2.4;
      coin.x += (coin.tx - coin.x) * Math.min(1, dt * 7);
      coin.y += (coin.ty - coin.y) * Math.min(1, dt * 7);
      if (coin.t >= 1) {
        coin.landed = true;
        coin.x = coin.tx; coin.y = coin.ty;
        for (const g of game.guards) {
          if (Math.hypot(g.x - coin.x, g.y - coin.y) < 340) {
            g.state = "investigate";
            g.target = { x: coin.x, y: coin.y };
            g.wait = 0;
          }
        }
        say("The coin sings. Heads turn.");
      }
    } else coin.ring += dt;
  }
  game.coins = game.coins.filter((c) => !c.landed || c.ring < 2.6);

  for (const g of game.guards) updateGuard(g, dt);

  // Detection: vision cone + line of sight + distance + sneak modifier.
  let seen = 0;
  game.seenBy = null;
  for (const g of game.guards) {
    const d = dist(g, p);
    const range = p.sneak ? 205 : 255;
    const inCone = Math.abs(angDiff(Math.atan2(p.y - g.y, p.x - g.x), g.angle)) < 0.62;
    const closeSense = d < (p.sneak ? 34 : 52);
    g.alert = Math.max(0, g.alert - dt * 0.7);
    if ((inCone && d < range && lineOfSight(g, p)) || (closeSense && lineOfSight(g, p))) {
      const strength = clamp(1.25 - d / range, 0.25, 1.2) * (p.sneak ? 0.55 : 1) * (p.moving && !p.sneak ? 1.15 : 0.8);
      seen = Math.max(seen, strength);
      g.alert = 1;
      game.seenBy = g;
    }
    if (d < 30) game.detection = 1;
  }
  if (seen > 0) {
    if (game.detection < 0.35 && game.detection + seen * dt * 0.85 >= 0.35) sound.alert();
    game.detection = clamp(game.detection + seen * dt * 0.85, 0, 1);
  } else {
    game.detection = clamp(game.detection - dt * 0.32, 0, 1);
  }
  if (game.detection >= 1) {
    game.mode = "caught";
    game.catches++;
    game.shake = 9;
    sound.caught();
    burst(p.x, p.y, "#ff5470", 34);
    say("Spotted. The vault keeps its secret — this time.");
    return;
  }

  const key = { x: game.level.keycard[0], y: game.level.keycard[1] };
  if (!game.hasKey && dist(p, key) < 34) {
    game.hasKey = true;
    sound.keycard();
    burst(key.x, key.y, "#ffd166", 26);
    say("Keycard lifted. Now vanish through the green door.");
  }
  const exit = { x: game.level.exit[0], y: game.level.exit[1] };
  if (dist(p, exit) < 42) {
    if (game.hasKey) {
      game.mode = game.levelIndex + 1 < LEVELS.length ? "clear" : "victory";
      sound.win();
      burst(exit.x, exit.y, "#39e6a3", 44);
      say(game.mode === "victory" ? "Out, unseen, with the Ninth Bell's key." : "Clean exit. No one saw a thing.");
    } else if (game.messageT <= 0) {
      say("Locked. The brass keycard opens this door.");
    }
  }
}
function spawnDust(x, y) {
  game.particles.push({ x, y, vx: (Math.random() - 0.5) * 22, vy: -Math.random() * 18, life: 0.55, r: 2.4, color: "rgba(160,190,220,0.35)" });
}
function burst(x, y, color, n) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, s = 45 + Math.random() * 150;
    game.particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.7 + Math.random() * 0.5, r: 2 + Math.random() * 3, color });
  }
}

// ---------- rendering ----------
function roundRect(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
function drawFloor() {
  const grad = ctx.createRadialGradient(W / 2, H / 2, 120, W / 2, H / 2, 820);
  grad.addColorStop(0, "#18243c");
  grad.addColorStop(0.55, "#101a2e");
  grad.addColorStop(1, "#080e1b");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = "rgba(120,160,220,0.07)";
  ctx.lineWidth = 1;
  for (let x = 46; x < W - 46; x += 58) { ctx.beginPath(); ctx.moveTo(x, 46); ctx.lineTo(x, H - 46); ctx.stroke(); }
  for (let y = 46; y < H - 46; y += 58) { ctx.beginPath(); ctx.moveTo(46, y); ctx.lineTo(W - 46, y); ctx.stroke(); }
  // carpet runner
  ctx.fillStyle = "rgba(112,32,72,0.28)";
  ctx.fillRect(46, H / 2 - 42, W - 92, 84);
  ctx.strokeStyle = "rgba(255,190,120,0.22)";
  ctx.strokeRect(46, H / 2 - 42, W - 92, 84);
  // outer wall
  ctx.strokeStyle = "#2b3d63";
  ctx.lineWidth = 10;
  ctx.strokeRect(41, 41, W - 82, H - 82);
  ctx.strokeStyle = "rgba(255,209,102,0.35)";
  ctx.lineWidth = 2;
  ctx.strokeRect(48, 48, W - 96, H - 96);
}
function drawBlockers() {
  for (const [x, y, w, h] of game.level.walls) {
    ctx.fillStyle = "rgba(0,0,0,0.38)";
    roundRect(x + 5, y + 8, w, h, 5); ctx.fill();
    const g = ctx.createLinearGradient(x, y, x, y + h);
    g.addColorStop(0, "#33497a"); g.addColorStop(1, "#1d2c4d");
    ctx.fillStyle = g;
    roundRect(x, y, w, h, 5); ctx.fill();
    ctx.strokeStyle = "rgba(160,200,255,0.45)"; ctx.lineWidth = 1.6;
    roundRect(x, y, w, h, 5); ctx.stroke();
    ctx.fillStyle = "rgba(255,209,102,0.5)";
    if (w > h) ctx.fillRect(x + 6, y + 3, w - 12, 3); else ctx.fillRect(x + 3, y + 6, 3, h - 12);
  }
  for (const [x, y, w, h] of game.level.crates) {
    ctx.fillStyle = "rgba(0,0,0,0.4)";
    roundRect(x + 5, y + 8, w, h, 6); ctx.fill();
    const g = ctx.createLinearGradient(x, y, x + w, y + h);
    g.addColorStop(0, "#6d4a2f"); g.addColorStop(1, "#45301f");
    ctx.fillStyle = g;
    roundRect(x, y, w, h, 6); ctx.fill();
    ctx.strokeStyle = "#a87948"; ctx.lineWidth = 2;
    roundRect(x, y, w, h, 6); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x + 4, y + 4); ctx.lineTo(x + w - 4, y + h - 4);
    ctx.moveTo(x + w - 4, y + 4); ctx.lineTo(x + 4, y + h - 4);
    ctx.strokeStyle = "rgba(210,160,100,0.55)"; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = "rgba(255,230,180,0.75)";
    ctx.font = "700 10px system-ui";
    ctx.textAlign = "center";
    ctx.fillText("COVER", x + w / 2, y + h / 2 + 3);
  }
}
function drawCone(g) {
  const range = 255, half = 0.62;
  const alert = g.alert > 0.05;
  const grad = ctx.createRadialGradient(g.x, g.y, 12, g.x, g.y, range);
  grad.addColorStop(0, alert ? "rgba(255,70,90,0.42)" : "rgba(255,214,90,0.34)");
  grad.addColorStop(1, alert ? "rgba(255,70,90,0)" : "rgba(255,214,90,0)");
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(g.x, g.y);
  // Clip the cone against blockers by stepping rays.
  const steps = 26;
  for (let i = 0; i <= steps; i++) {
    const a = g.angle - half + (2 * half * i) / steps;
    let d = range;
    for (let s = 18; s <= range; s += 14) {
      const px = g.x + Math.cos(a) * s, py = g.y + Math.sin(a) * s;
      if (px < 48 || px > W - 48 || py < 48 || py > H - 48 || blockers().some((b) => px >= b[0] && px <= b[0] + b[2] && py >= b[1] && py <= b[1] + b[3])) { d = s; break; }
    }
    ctx.lineTo(g.x + Math.cos(a) * d, g.y + Math.sin(a) * d);
  }
  ctx.closePath();
  ctx.fill();
}
function drawPerson(x, y, angle, body, hood, isPlayer) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = "rgba(0,0,0,0.42)";
  ctx.beginPath(); ctx.ellipse(3, 13, 17, 7, 0, 0, Math.PI * 2); ctx.fill();
  ctx.rotate(angle);
  // shoulders / cloak
  ctx.fillStyle = body;
  ctx.beginPath(); ctx.ellipse(0, 0, 17, 14, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,0.35)"; ctx.lineWidth = 1.5; ctx.stroke();
  // head / hood
  ctx.fillStyle = hood;
  ctx.beginPath(); ctx.arc(5, 0, 9.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#f2c9a0";
  ctx.beginPath(); ctx.arc(8, 0, 6, 0, Math.PI * 2); ctx.fill();
  // facing visor / eyes
  ctx.fillStyle = isPlayer ? "#0b2b33" : "#20131a";
  ctx.beginPath(); ctx.arc(11.5, -2.6, 1.7, 0, Math.PI * 2); ctx.arc(11.5, 2.6, 1.7, 0, Math.PI * 2); ctx.fill();
  if (isPlayer) {
    ctx.strokeStyle = "#39e6d2"; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.arc(2, 0, 13, -0.9, 0.9); ctx.stroke();
  } else {
    ctx.fillStyle = "#ffd166";
    ctx.fillRect(-3, -11, 7, 4);
    ctx.fillStyle = "#ff5470";
    ctx.beginPath(); ctx.arc(-9, 0, 3.4, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}
function drawObjectives() {
  const [kx, ky] = game.level.keycard;
  const [ex, ey] = game.level.exit;
  if (!game.hasKey) {
    const pulse = 1 + Math.sin(game.time * 4) * 0.09;
    ctx.save();
    ctx.translate(kx, ky); ctx.scale(pulse, pulse); ctx.rotate(-0.22);
    ctx.shadowColor = "#ffd166"; ctx.shadowBlur = 24;
    ctx.fillStyle = "#ffd166";
    roundRect(-24, -15, 48, 30, 6); ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = "#7a5410"; ctx.fillRect(-24, -4, 48, 7);
    ctx.fillStyle = "#3d2c05"; ctx.font = "800 10px system-ui"; ctx.textAlign = "center";
    ctx.fillText("KEYCARD", 0, 11);
    ctx.restore();
    label(kx, ky - 34, "STEAL", "#ffd166");
  }
  // exit door
  ctx.save();
  ctx.translate(ex, ey);
  ctx.shadowColor = game.hasKey ? "#39e6a3" : "#5b7aa8";
  ctx.shadowBlur = game.hasKey ? 30 : 8;
  ctx.fillStyle = game.hasKey ? "#123d2c" : "#1a2740";
  roundRect(-30, -42, 60, 84, 8); ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = game.hasKey ? "#39e6a3" : "#5b7aa8"; ctx.lineWidth = 3;
  roundRect(-30, -42, 60, 84, 8); ctx.stroke();
  ctx.fillStyle = game.hasKey ? "#39e6a3" : "#8fb0dd";
  ctx.font = "900 15px system-ui"; ctx.textAlign = "center";
  ctx.fillText("EXIT", 0, -12);
  ctx.font = "700 20px system-ui";
  ctx.fillText(game.hasKey ? "➜" : "🔒", 0, 20);
  ctx.restore();
  label(ex, ey - 58, game.hasKey ? "ESCAPE" : "LOCKED EXIT", game.hasKey ? "#39e6a3" : "#8fb0dd");
}
function label(x, y, text, color) {
  ctx.font = "800 12px system-ui";
  const w = ctx.measureText(text).width + 18;
  ctx.fillStyle = "rgba(5,10,20,0.78)";
  roundRect(x - w / 2, y - 13, w, 22, 11); ctx.fill();
  ctx.strokeStyle = color; ctx.lineWidth = 1.2;
  roundRect(x - w / 2, y - 13, w, 22, 11); ctx.stroke();
  ctx.fillStyle = color; ctx.textAlign = "center";
  ctx.fillText(text, x, y + 2);
}
function drawHUD() {
  ctx.fillStyle = "rgba(5,10,20,0.82)";
  roundRect(18, 14, 520, 58, 14); ctx.fill();
  ctx.strokeStyle = "rgba(140,190,255,0.4)"; ctx.stroke();
  ctx.textAlign = "left";
  ctx.fillStyle = "#eaf4ff"; ctx.font = "900 21px system-ui";
  ctx.fillText(`VELVET SHADOW`, 36, 39);
  ctx.fillStyle = "#9fc3ee"; ctx.font = "600 14px system-ui";
  ctx.fillText(`Level ${game.levelIndex + 1}/3 · ${game.level.name}`, 36, 61);
  ctx.textAlign = "right";
  ctx.fillStyle = game.hasKey ? "#39e6a3" : "#ffd166"; ctx.font = "800 16px system-ui";
  ctx.fillText(game.hasKey ? "KEYCARD ✓ → EXIT" : "STEAL THE KEYCARD", 522, 39);
  ctx.fillStyle = "#cfe4ff"; ctx.font = "600 14px system-ui";
  ctx.fillText(`Decoys ${"●".repeat(game.decoys)}${"○".repeat(Math.max(0, game.level.decoys - game.decoys))}   ${game.levelTime.toFixed(1)}s`, 522, 61);

  // detection meter
  const x = W - 330, y = 16, w = 300;
  ctx.fillStyle = "rgba(5,10,20,0.82)";
  roundRect(x - 14, y - 2, w + 28, 58, 14); ctx.fill();
  ctx.strokeStyle = game.detection > 0.65 ? "#ff5470" : "rgba(140,190,255,0.4)"; ctx.stroke();
  ctx.textAlign = "left"; ctx.fillStyle = "#eaf4ff"; ctx.font = "800 14px system-ui";
  ctx.fillText(game.detection > 0.05 ? "👁  BEING SEEN" : "👁  UNSEEN", x, y + 18);
  ctx.fillStyle = "rgba(255,255,255,0.14)";
  roundRect(x, y + 27, w, 14, 7); ctx.fill();
  const grad = ctx.createLinearGradient(x, 0, x + w, 0);
  grad.addColorStop(0, "#ffd166"); grad.addColorStop(1, "#ff2e55");
  ctx.fillStyle = grad;
  if (game.detection > 0.01) { roundRect(x, y + 27, w * game.detection, 14, 7); ctx.fill(); }

  ctx.fillStyle = "rgba(5,10,20,0.72)";
  roundRect(18, H - 44, 760, 32, 10); ctx.fill();
  ctx.fillStyle = "#b9d4f5"; ctx.font = "600 14px system-ui"; ctx.textAlign = "left";
  ctx.fillText("WASD / Arrows move · Shift sneak · Mouse aim + Space / Click throw decoy · P pause · R restart · M mute", 32, H - 23);
  if (game.mode === "play" && game.messageT > 0 && game.message) {
    ctx.font = "800 19px system-ui";
    const w2 = ctx.measureText(game.message).width + 44;
    ctx.fillStyle = "rgba(8,14,28,0.9)";
    roundRect(W / 2 - w2 / 2, 86, w2, 42, 14); ctx.fill();
    ctx.strokeStyle = "rgba(255,209,102,0.65)"; ctx.stroke();
    ctx.fillStyle = "#fff3d6"; ctx.textAlign = "center";
    ctx.fillText(game.message, W / 2, 113);
  }
}
function drawDecor() {
  // Museum dressing: display plinths, plants, wall paintings and floor medallions.
  const plinths = [[150, 140], [1130, 300], [640, 130], [150, 430], [1130, 650], [430, 650]];
  for (const [x, y] of plinths) {
    ctx.fillStyle = "rgba(90,130,190,0.13)";
    ctx.beginPath(); ctx.arc(x, y, 30, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "rgba(150,200,255,0.35)"; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.arc(x, y, 30, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = "#ffd166"; ctx.font = "20px system-ui"; ctx.textAlign = "center";
    ctx.fillText("◆", x, y + 7);
  }
  const plants = [[90, 330], [1190, 180], [1190, 440]];
  for (const [x, y] of plants) {
    ctx.fillStyle = "#5d3d24";
    ctx.beginPath(); ctx.arc(x, y, 13, 0, Math.PI * 2); ctx.fill();
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2 + x;
      ctx.fillStyle = i % 2 ? "rgba(52,180,120,0.85)" : "rgba(38,140,95,0.85)";
      ctx.beginPath();
      ctx.ellipse(x + Math.cos(a) * 13, y + Math.sin(a) * 11, 11, 5.5, a, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.font = "800 13px Georgia, serif"; ctx.textAlign = "center";
  ctx.fillStyle = "rgba(255,220,160,0.4)";
  ctx.fillText("✦  NIGHT VAULT  ✦", W / 2, 72);
}
function drawWorld() {
  drawFloor();
  drawDecor();
  for (const g of game.guards) drawCone(g);
  drawObjectives();
  drawBlockers();
  for (const coin of game.coins) {
    if (coin.landed) {
      ctx.strokeStyle = `rgba(255,209,102,${Math.max(0, 0.75 - coin.ring * 0.28)})`;
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(coin.x, coin.y, 14 + coin.ring * 52, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = "#ffd166"; ctx.font = "900 20px system-ui"; ctx.textAlign = "center";
      ctx.fillText("♪", coin.x, coin.y - 16 - Math.sin(game.time * 6) * 3);
    }
    ctx.fillStyle = "#ffd166";
    ctx.beginPath(); ctx.arc(coin.x, coin.y, 6, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "#9a6b12"; ctx.stroke();
  }
  for (const g of game.guards) {
    drawPerson(g.x, g.y, g.angle, "#5b2333", "#2a1420", false);
    if (g.alert > 0.05) label(g.x, g.y - 34, "!", "#ff5470");
    else if (g.state === "investigate") label(g.x, g.y - 34, "?", "#ffd166");
  }
  const p = game.player;
  if (p.sneak) {
    ctx.strokeStyle = "rgba(57,230,210,0.5)"; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(p.x, p.y, 24 + Math.sin(game.time * 5) * 2, 0, Math.PI * 2); ctx.stroke();
  }
  drawPerson(p.x, p.y, p.angle, "#0e4a56", "#07303a", true);
  label(p.x, p.y - 36, p.sneak ? "SNEAKING" : "YOU", "#39e6d2");
  for (const pt of game.particles) {
    ctx.globalAlpha = clamp(pt.life, 0, 1);
    ctx.fillStyle = pt.color;
    ctx.beginPath(); ctx.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  // vignette
  const v = ctx.createRadialGradient(W / 2, H / 2, 360, W / 2, H / 2, 820);
  v.addColorStop(0, "rgba(0,0,0,0)"); v.addColorStop(1, "rgba(0,0,0,0.42)");
  ctx.fillStyle = v; ctx.fillRect(0, 0, W, H);
  drawHUD();
}
function panel(title, lines, accent = "#ffd166") {
  ctx.fillStyle = "rgba(4,8,16,0.68)";
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = "rgba(10,18,34,0.96)";
  roundRect(W / 2 - 430, 128, 860, 464, 26); ctx.fill();
  ctx.strokeStyle = accent; ctx.lineWidth = 2.5;
  roundRect(W / 2 - 430, 128, 860, 464, 26); ctx.stroke();
  ctx.textAlign = "center";
  ctx.fillStyle = accent; ctx.font = "900 64px Georgia, serif";
  ctx.fillText(title, W / 2, 228);
  ctx.fillStyle = "#dcecff"; ctx.font = "600 21px system-ui";
  lines.forEach((line, i) => ctx.fillText(line, W / 2, 292 + i * 36));
}
function draw() {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = "#070b14";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  const shX = game.shake ? (Math.random() - 0.5) * game.shake : 0;
  const shY = game.shake ? (Math.random() - 0.5) * game.shake : 0;
  ctx.setTransform(view.scale, 0, 0, view.scale, view.ox + shX * view.scale, view.oy + shY * view.scale);
  if (!game.level) loadLevel(0);
  drawWorld();
  if (game.mode === "title") {
    panel("VELVET SHADOW", [
      "N I G H T   V A U L T",
      "Slip past vision cones. Hide behind cover. Throw decoy coins.",
      "Steal the brass keycard in each of 3 vaults and reach the exit unseen.",
      "",
      "WASD / Arrows — move      Shift — sneak",
      "Mouse + Space / Click — throw a decoy coin",
      "",
      "Press Enter or click to begin",
    ]);
  } else if (game.mode === "pause") {
    panel("PAUSED", ["The guards hold their breath.", "", "Press P or Enter to continue"], "#8fb0dd");
  } else if (game.mode === "caught") {
    panel("SPOTTED", [
      "A vision cone found you and the alarm sang.",
      `Caught ${game.catches} time${game.catches === 1 ? "" : "s"} · Level time ${game.levelTime.toFixed(1)}s`,
      "",
      "Sneak with Shift. Break line of sight behind cover.",
      "Throw a coin to turn heads away.",
      "",
      "Press Enter to try the vault again",
    ], "#ff5470");
  } else if (game.mode === "clear") {
    panel("CLEAN EXIT", [
      `${game.level.name} — cleared in ${game.levelTime.toFixed(1)}s`,
      "No alarm. No witness. Only a missing keycard.",
      "",
      "Press Enter for the next vault",
    ], "#39e6a3");
  } else if (game.mode === "victory") {
    panel("UNSEEN", [
      "Three vaults. Three keycards. Zero witnesses.",
      `Total time ${game.totalTime.toFixed(1)}s · Caught ${game.catches} times`,
      "",
      "The Ninth Bell never rang.",
      "",
      "Press Enter to play again",
    ], "#39e6a3");
  }
}

// Deterministic screenshot scenes (?shot=title|play|alert|win): real game code, posed state.
if (SHOT) {
  loadLevel(SHOT === "win" ? 2 : 0);
  if (SHOT === "title") game.mode = "title";
  if (SHOT === "play") {
    game.mode = "play";
    game.player.x = 430; game.player.y = 560; game.player.angle = -0.5; game.player.sneak = true;
    game.guards[0].x = 390; game.guards[0].y = 300; game.guards[0].angle = Math.PI / 2;
    game.coins.push({ x: 690, y: 300, tx: 690, ty: 300, t: 1, landed: true, ring: 0.7 });
    game.guards[1].state = "investigate"; game.guards[1].target = { x: 690, y: 300 };
    say("The coin sings. Heads turn.");
  }
  if (SHOT === "alert") {
    game.mode = "play";
    game.player.x = 470; game.player.y = 430; game.player.angle = 0.2;
    game.guards[0].x = 390; game.guards[0].y = 430; game.guards[0].angle = 0; game.guards[0].alert = 1;
    game.detection = 0.72;
    game.hasKey = true;
    say("Being seen — break line of sight!");
  }
  if (SHOT === "win") {
    game.mode = "victory";
    game.totalTime = 148.4; game.catches = 1; game.hasKey = true;
    game.player.x = 220; game.player.y = 180;
  }
} else {
  loadLevel(0);
  game.mode = "title";
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.033, (now - last) / 1000);
  last = now;
  if (!SHOT) update(dt);
  else game.time += dt * 0.25;
  draw();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
