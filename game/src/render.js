// render.js — everything the player sees, drawn on one canvas: a
// pre-rendered coastal backdrop (ocean, sand, grass, asphalt, curbs and
// decorations), the cars with skid marks, and the HUD (lap counter, speed,
// position, race time, boost meter and minimap), plus the title, countdown
// and results screens.

import { WORLD_WIDTH, WORLD_HEIGHT, LAP_COUNT } from './track.js';

const VIEW_W = 1280;
const VIEW_H = 800;

// Deterministic decoration scatter, so every load paints the same coast.
function mulberry32(seed) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function formatTime(seconds) {
  if (seconds === null || seconds === undefined || !Number.isFinite(seconds)) return '--:--.---';
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  const ms = Math.floor((seconds % 1) * 1000);
  return `${m}:${String(s).padStart(2, '0')}.${String(ms).padStart(3, '0')}`;
}

function ordinal(n) {
  return n === 1 ? '1st' : n === 2 ? '2nd' : n === 3 ? '3rd' : `${n}th`;
}

// Offset a sample sideways by `d` pixels (positive = left of travel).
function offsetPoint(sample, d) {
  const nx = Math.cos(sample.angle + Math.PI / 2);
  const ny = Math.sin(sample.angle + Math.PI / 2);
  return { x: sample.x + nx * d, y: sample.y + ny * d };
}

function tracePath(ctx, points) {
  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  for (let i = 1; i < points.length; i++) ctx.lineTo(points[i].x, points[i].y);
  ctx.closePath();
}

function drawPalm(ctx, x, y, s) {
  ctx.strokeStyle = '#8a5a2b';
  ctx.lineWidth = 5 * s;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.quadraticCurveTo(x + 6 * s, y - 16 * s, x + 2 * s, y - 26 * s);
  ctx.stroke();
  ctx.fillStyle = '#2e8b47';
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.4;
    ctx.beginPath();
    ctx.ellipse(x + 2 * s + Math.cos(a) * 13 * s, y - 26 * s + Math.sin(a) * 8 * s, 13 * s, 5 * s, a, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#6b4a1f';
  ctx.beginPath();
  ctx.arc(x + 3 * s, y - 24 * s, 4 * s, 0, Math.PI * 2);
  ctx.fill();
}

function drawUmbrella(ctx, x, y, color) {
  ctx.strokeStyle = '#7a5c33';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x, y - 22);
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x, y - 34);
  ctx.lineTo(x - 20, y - 16);
  ctx.lineTo(x + 20, y - 16);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.65)';
  ctx.beginPath();
  ctx.moveTo(x, y - 34);
  ctx.lineTo(x - 7, y - 16);
  ctx.lineTo(x + 7, y - 16);
  ctx.closePath();
  ctx.fill();
}

// Paint the whole world once onto an offscreen canvas: ocean, sand, grass,
// the asphalt with its curbs and centre line, the checkered start line,
// boost pads, palms, umbrellas, tyre stacks and the grandstand.
function buildBackdrop(track) {
  const canvas = document.createElement('canvas');
  canvas.width = WORLD_WIDTH;
  canvas.height = WORLD_HEIGHT;
  const ctx = canvas.getContext('2d');
  const rand = mulberry32(20261203);

  // Ocean.
  const ocean = ctx.createLinearGradient(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
  ocean.addColorStop(0, '#1f6f9e');
  ocean.addColorStop(0.5, '#2a86b8');
  ocean.addColorStop(1, '#1d5f8a');
  ctx.fillStyle = ocean;
  ctx.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
  // Gentle waves.
  ctx.strokeStyle = 'rgba(255,255,255,0.14)';
  ctx.lineWidth = 3;
  for (let i = 0; i < 26; i++) {
    const y = rand() * WORLD_HEIGHT;
    const x = rand() * WORLD_WIDTH;
    ctx.beginPath();
    ctx.arc(x, y, 26 + rand() * 40, Math.PI * 0.15, Math.PI * 0.85);
    ctx.stroke();
  }

  // Sand ring, then the grass infield.
  ctx.fillStyle = '#e9d6a4';
  roundRect(ctx, 70, 70, WORLD_WIDTH - 140, WORLD_HEIGHT - 140, 130);
  ctx.fill();
  ctx.fillStyle = '#57a85e';
  roundRect(ctx, 150, 150, WORLD_WIDTH - 300, WORLD_HEIGHT - 300, 100);
  ctx.fill();
  // Grass mottling.
  for (let i = 0; i < 420; i++) {
    ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(0,60,0,0.06)';
    ctx.beginPath();
    ctx.arc(150 + rand() * (WORLD_WIDTH - 300), 150 + rand() * (WORLD_HEIGHT - 300), 8 + rand() * 26, 0, Math.PI * 2);
    ctx.fill();
  }

  const { samples } = track;
  const half = track.halfWidth;

  // Asphalt: a wide dark bed, then the road surface.
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  tracePath(ctx, samples);
  ctx.strokeStyle = '#2c313a';
  ctx.lineWidth = half * 2 + 26;
  ctx.stroke();
  tracePath(ctx, samples);
  ctx.strokeStyle = '#41474f';
  ctx.lineWidth = half * 2;
  ctx.stroke();
  // Centre dashes.
  tracePath(ctx, samples);
  ctx.strokeStyle = 'rgba(255,255,255,0.5)';
  ctx.lineWidth = 4;
  ctx.setLineDash([34, 44]);
  ctx.stroke();
  ctx.setLineDash([]);

  // Red/white curbs on both edges.
  for (const side of [-1, 1]) {
    const edge = samples.map((s) => offsetPoint(s, side * half));
    tracePath(ctx, edge);
    ctx.strokeStyle = '#d9382b';
    ctx.lineWidth = 12;
    ctx.setLineDash([30, 30]);
    ctx.stroke();
    tracePath(ctx, edge);
    ctx.strokeStyle = '#f4f1e6';
    ctx.lineWidth = 12;
    ctx.setLineDash([30, 30]);
    ctx.lineDashOffset = 30;
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.lineDashOffset = 0;
  }

  // Start/finish: a checkered band across the road at progress 0.
  const start = track.start;
  const nx = Math.cos(start.angle + Math.PI / 2);
  const ny = Math.sin(start.angle + Math.PI / 2);
  const fx = Math.cos(start.angle);
  const fy = Math.sin(start.angle);
  const rows = 2;
  const cols = 10;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      ctx.fillStyle = (r + c) % 2 === 0 ? '#111111' : '#f8f8f8';
      const cx = start.x - nx * half + (nx * half * 2 * (c + 0.5)) / cols + fx * (r - 0.5) * 16;
      const cy = start.y - ny * half + (ny * half * 2 * (c + 0.5)) / cols + fy * (r - 0.5) * 16;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(start.angle);
      ctx.fillRect(-8, -(half * 2 / cols) / 2, 16, half * 2 / cols);
      ctx.restore();
    }
  }

  // Boost pads: cyan chevrons on the road.
  for (const boost of track.boosts) {
    const p = boost.point;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.angle);
    ctx.fillStyle = 'rgba(0, 229, 255, 0.85)';
    for (let k = -1; k <= 1; k++) {
      ctx.beginPath();
      ctx.moveTo(k * 26 - 12, -34);
      ctx.lineTo(k * 26 + 12, 0);
      ctx.lineTo(k * 26 - 12, 34);
      ctx.lineTo(k * 26 - 2, 0);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  // Grid boxes behind the start line.
  for (let i = 0; i < 4; i++) {
    const slot = track.at(((i * 0.012 + 0.985) % 1));
    const lateral = (i % 2 === 0 ? -34 : 34);
    const p = offsetPoint(slot, lateral);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(slot.angle);
    ctx.strokeStyle = 'rgba(255,255,255,0.65)';
    ctx.lineWidth = 3;
    ctx.strokeRect(-26, -15, 52, 30);
    ctx.restore();
  }

  // Grandstand beside the start straight.
  const stand = offsetPoint(track.at(0.03), -half - 90);
  ctx.save();
  ctx.translate(stand.x, stand.y);
  ctx.rotate(track.at(0.03).angle);
  ctx.fillStyle = '#8e9aa8';
  roundRect(ctx, -110, -46, 220, 92, 8);
  ctx.fill();
  ctx.fillStyle = '#5d6b7a';
  for (let r = 0; r < 3; r++) ctx.fillRect(-100, -38 + r * 28, 200, 18);
  ctx.fillStyle = '#ff5a4e';
  ctx.fillRect(-100, -46, 200, 10);
  ctx.restore();

  // Tyre stacks guarding the hairpin and the kink.
  for (const f of [0.36, 0.62, 0.9]) {
    const p = track.at(f);
    const outside = offsetPoint(p, half + 34);
    for (let k = 0; k < 3; k++) {
      ctx.fillStyle = '#1c1e22';
      ctx.beginPath();
      ctx.arc(outside.x + k * 26 - 26, outside.y, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#3a3d44';
      ctx.beginPath();
      ctx.arc(outside.x + k * 26 - 26, outside.y, 6, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Palms and umbrellas on the sand, clear of the road.
  const clearOfRoad = (x, y) => {
    let min = Infinity;
    for (let i = 0; i < samples.length; i += 8) {
      const dx = samples[i].x - x;
      const dy = samples[i].y - y;
      const d = dx * dx + dy * dy;
      if (d < min) min = d;
    }
    return Math.sqrt(min) > 170;
  };
  let placed = 0;
  let tries = 0;
  while (placed < 26 && tries < 400) {
    tries++;
    const x = 90 + rand() * (WORLD_WIDTH - 180);
    const y = 90 + rand() * (WORLD_HEIGHT - 180);
    if (!clearOfRoad(x, y)) continue;
    // Keep the sand band: palms live near the edge of the island.
    const nearEdge = x < 260 || x > WORLD_WIDTH - 260 || y < 260 || y > WORLD_HEIGHT - 260;
    if (!nearEdge && rand() > 0.3) continue;
    if (rand() > 0.72) drawUmbrella(ctx, x, y, ['#ff5a4e', '#ffd23e', '#2ec4e6'][placed % 3]);
    else drawPalm(ctx, x, y, 0.9 + rand() * 0.5);
    placed++;
  }

  return canvas;
}

function drawCar(ctx, car) {
  ctx.save();
  ctx.translate(car.x, car.y);
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath();
  ctx.ellipse(3, 5, 24, 13, car.angle, 0, Math.PI * 2);
  ctx.fill();
  ctx.rotate(car.angle);
  // Body.
  ctx.fillStyle = car.color;
  roundRect(ctx, -24, -13, 48, 26, 9);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.25)';
  roundRect(ctx, -24, -13, 48, 9, 9);
  ctx.fill();
  // Nose and rear wing.
  ctx.fillStyle = car.accent;
  ctx.fillRect(18, -13, 7, 26);
  ctx.fillRect(-27, -16, 6, 32);
  // Cockpit and windshield.
  ctx.fillStyle = '#18242e';
  roundRect(ctx, -6, -9, 16, 18, 5);
  ctx.fill();
  ctx.fillStyle = 'rgba(180,225,255,0.85)';
  roundRect(ctx, 6, -8, 6, 16, 3);
  ctx.fill();
  // Wheels.
  ctx.fillStyle = '#14161a';
  ctx.fillRect(-17, -16, 11, 5);
  ctx.fillRect(-17, 11, 11, 5);
  ctx.fillRect(9, -16, 11, 5);
  ctx.fillRect(9, 11, 11, 5);
  // Number roundel.
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(-1, 0, 7.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#18242e';
  ctx.font = 'bold 10px "Trebuchet MS", Verdana, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(car.number), -1, 0.5);
  ctx.restore();
}

function drawMinimap(ctx, track, cars, player) {
  const boxX = VIEW_W - 250;
  const boxY = 16;
  const boxW = 234;
  const boxH = 158;
  ctx.save();
  ctx.fillStyle = 'rgba(8, 24, 36, 0.72)';
  roundRect(ctx, boxX, boxY, boxW, boxH, 12);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 1;
  ctx.stroke();
  const sx = (boxW - 24) / WORLD_WIDTH;
  const sy = (boxH - 24) / WORLD_HEIGHT;
  const scale = Math.min(sx, sy);
  const ox = boxX + (boxW - WORLD_WIDTH * scale) / 2;
  const oy = boxY + (boxH - WORLD_HEIGHT * scale) / 2;
  ctx.beginPath();
  track.samples.forEach((s, i) => {
    const x = ox + s.x * scale;
    const y = oy + s.y * scale;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.closePath();
  ctx.strokeStyle = '#e8e8e8';
  ctx.lineWidth = 5;
  ctx.stroke();
  ctx.strokeStyle = '#41474f';
  ctx.lineWidth = 2;
  ctx.stroke();
  for (const car of cars) {
    ctx.fillStyle = car.color;
    ctx.beginPath();
    ctx.arc(ox + car.x * scale, oy + car.y * scale, car === player ? 6 : 4.5, 0, Math.PI * 2);
    ctx.fill();
    if (car === player) {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawHud(ctx, view) {
  const { player, cars, raceTime, order } = view;
  const position = order.indexOf(player) + 1;
  ctx.save();
  ctx.textBaseline = 'alphabetic';

  // Lap counter, top-left.
  ctx.fillStyle = 'rgba(8, 24, 36, 0.72)';
  roundRect(ctx, 16, 16, 218, 92, 12);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 34px "Trebuchet MS", Verdana, sans-serif';
  ctx.textAlign = 'left';
  const lapLabel = player.finished ? `FINISH` : `LAP ${Math.min(player.lap, LAP_COUNT)}/${LAP_COUNT}`;
  ctx.fillText(lapLabel, 32, 56);
  ctx.font = '16px "Trebuchet MS", Verdana, sans-serif';
  ctx.fillStyle = '#bfe3ff';
  ctx.fillText(`TIME  ${formatTime(raceTime)}`, 32, 82);
  ctx.fillStyle = '#ffd23e';
  ctx.fillText(`BEST  ${formatTime(player.bestLap)}`, 32, 96);

  // Position badge, top-centre.
  ctx.fillStyle = position === 1 ? '#ffd23e' : 'rgba(8, 24, 36, 0.72)';
  roundRect(ctx, VIEW_W / 2 - 62, 16, 124, 84, 12);
  ctx.fill();
  ctx.fillStyle = position === 1 ? '#18242e' : '#ffffff';
  ctx.font = 'bold 36px "Trebuchet MS", Verdana, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(ordinal(position), VIEW_W / 2, 56);
  ctx.font = 'bold 13px "Trebuchet MS", Verdana, sans-serif';
  ctx.fillStyle = position === 1 ? '#18242e' : '#bfe3ff';
  ctx.fillText('POSITION', VIEW_W / 2, 84);

  drawMinimap(ctx, view.track, cars, player);

  // Speed readout, bottom-right.
  const kmh = Math.round(Math.abs(player.speed) * 0.55);
  ctx.fillStyle = 'rgba(8, 24, 36, 0.72)';
  roundRect(ctx, VIEW_W - 236, VIEW_H - 118, 220, 102, 12);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 11px "Trebuchet MS", Verdana, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('BOOST  [SPACE]', VIEW_W - 220, VIEW_H - 100);
  ctx.fillStyle = player.boosting ? '#00e5ff' : '#ffffff';
  ctx.font = 'bold 58px "Trebuchet MS", Verdana, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(String(kmh), VIEW_W - 76, VIEW_H - 52);
  ctx.font = 'bold 16px "Trebuchet MS", Verdana, sans-serif';
  ctx.fillStyle = '#bfe3ff';
  ctx.fillText('km/h', VIEW_W - 30, VIEW_H - 52);
  // Boost meter.
  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  roundRect(ctx, VIEW_W - 220, VIEW_H - 38, 188, 12, 6);
  ctx.fill();
  ctx.fillStyle = player.boost > 25 ? '#00e5ff' : '#ff5a4e';
  roundRect(ctx, VIEW_W - 220, VIEW_H - 38, 188 * (player.boost / 100), 12, 6);
  ctx.fill();

  // Controls hint, bottom-left.
  ctx.fillStyle = 'rgba(8, 24, 36, 0.55)';
  roundRect(ctx, 16, VIEW_H - 44, 330, 28, 8);
  ctx.fill();
  ctx.fillStyle = '#dfeefc';
  ctx.font = '13px "Trebuchet MS", Verdana, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('Arrows / WASD drive  •  SPACE boost  •  P pause  •  M mute', 28, VIEW_H - 25);

  // Off-track and wrong-way warnings.
  if (player.offTrack && !player.finished) {
    ctx.fillStyle = '#ffb02e';
    ctx.font = 'bold 22px "Trebuchet MS", Verdana, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('OFF TRACK — SLOWING DOWN', VIEW_W / 2, 128);
  }
  if (player.wrongWay) {
    ctx.fillStyle = Math.floor(performance.now() / 300) % 2 === 0 ? '#ff3b30' : '#ffffff';
    ctx.font = 'bold 30px "Trebuchet MS", Verdana, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('⚠ WRONG WAY ⚠', VIEW_W / 2, 168);
  }
  if (view.message) {
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 34px "Trebuchet MS", Verdana, sans-serif';
    ctx.textAlign = 'center';
    ctx.shadowColor = 'rgba(0,0,0,0.6)';
    ctx.shadowBlur = 12;
    ctx.fillText(view.message, VIEW_W / 2, 220);
    ctx.shadowBlur = 0;
  }
  ctx.restore();
}

function drawCountdown(ctx, value) {
  ctx.save();
  ctx.textAlign = 'center';
  ctx.font = 'bold 150px "Trebuchet MS", Verdana, sans-serif';
  ctx.shadowColor = 'rgba(0,0,0,0.55)';
  ctx.shadowBlur = 24;
  if (value === 'GO!') {
    ctx.fillStyle = '#37d67a';
    ctx.fillText('GO!', VIEW_W / 2, VIEW_H / 2 + 40);
  } else {
    ctx.fillStyle = '#ff5a4e';
    ctx.fillText(String(value), VIEW_W / 2, VIEW_H / 2 + 40);
  }
  ctx.font = 'bold 26px "Trebuchet MS", Verdana, sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.fillText('GET READY…', VIEW_W / 2, VIEW_H / 2 + 100);
  ctx.restore();
}

function drawTitle(ctx, view) {
  ctx.save();
  // Darken the track preview so the type reads.
  const g = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  g.addColorStop(0, 'rgba(6, 20, 32, 0.25)');
  g.addColorStop(0.55, 'rgba(6, 20, 32, 0.55)');
  g.addColorStop(1, 'rgba(6, 20, 32, 0.88)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd23e';
  ctx.font = 'bold 30px "Trebuchet MS", Verdana, sans-serif';
  ctx.fillText('★  WELCOME TO THE COAST  ★', VIEW_W / 2, 150);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 96px "Trebuchet MS", Verdana, sans-serif';
  ctx.shadowColor = 'rgba(0,0,0,0.6)';
  ctx.shadowBlur = 18;
  ctx.fillText('APEX COAST GP', VIEW_W / 2, 260);
  ctx.shadowBlur = 0;
  ctx.font = '24px "Trebuchet MS", Verdana, sans-serif';
  ctx.fillStyle = '#bfe3ff';
  ctx.fillText('3 laps  •  4 cars  •  one seaside circuit  •  boost pads on the beach straight', VIEW_W / 2, 310);
  ctx.font = '19px "Trebuchet MS", Verdana, sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.fillText('↑ / W  accelerate      ↓ / S  brake & reverse      ← → / A D  steer      SPACE  boost', VIEW_W / 2, 380);
  ctx.fillText('Brake early for the hairpin — the kink rewards a lift, not a slide.', VIEW_W / 2, 414);
  const blink = Math.floor(performance.now() / 500) % 2 === 0;
  if (blink) {
    ctx.fillStyle = '#37d67a';
    ctx.font = 'bold 34px "Trebuchet MS", Verdana, sans-serif';
    ctx.fillText('PRESS ENTER OR CLICK TO RACE', VIEW_W / 2, 500);
  }
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.font = '15px "Trebuchet MS", Verdana, sans-serif';
  ctx.fillText('An original game — no network, no downloads, just you and the coast.', VIEW_W / 2, VIEW_H - 28);
  ctx.restore();
}

function drawResults(ctx, view) {
  ctx.save();
  ctx.fillStyle = 'rgba(6, 20, 32, 0.72)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const panelX = VIEW_W / 2 - 330;
  const panelY = 110;
  const panelW = 660;
  const panelH = 440;
  ctx.fillStyle = '#0e2a3d';
  roundRect(ctx, panelX, panelY, panelW, panelH, 18);
  ctx.fill();
  ctx.strokeStyle = '#ffd23e';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd23e';
  ctx.font = 'bold 44px "Trebuchet MS", Verdana, sans-serif';
  ctx.fillText('RACE COMPLETE', VIEW_W / 2, panelY + 66);
  ctx.fillStyle = '#ffffff';
  ctx.font = '20px "Trebuchet MS", Verdana, sans-serif';
  ctx.fillText('Apex Coast GP  •  3 laps', VIEW_W / 2, panelY + 100);
  const rows = view.results;
  rows.forEach((row, i) => {
    const y = panelY + 150 + i * 62;
    ctx.fillStyle = i === 0 ? 'rgba(255,210,62,0.16)' : 'rgba(255,255,255,0.05)';
    roundRect(ctx, panelX + 24, y - 34, panelW - 48, 52, 10);
    ctx.fill();
    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 24px "Trebuchet MS", Verdana, sans-serif';
    ctx.fillText(ordinal(i + 1), panelX + 48, y);
    ctx.fillStyle = row.car.color;
    ctx.beginPath();
    ctx.arc(panelX + 128, y - 8, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = '22px "Trebuchet MS", Verdana, sans-serif';
    ctx.fillText(row.car.name, panelX + 152, y);
    ctx.textAlign = 'right';
    ctx.font = 'bold 22px "Trebuchet MS", Verdana, sans-serif';
    ctx.fillText(row.timeText, panelX + panelW - 48, y);
    ctx.textAlign = 'left';
    ctx.font = '15px "Trebuchet MS", Verdana, sans-serif';
    ctx.fillStyle = '#bfe3ff';
    ctx.fillText(`best lap ${formatTime(row.car.bestLap)}`, panelX + 152, y + 22);
  });
  ctx.fillStyle = '#37d67a';
  ctx.font = 'bold 26px "Trebuchet MS", Verdana, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('PRESS R TO RACE AGAIN', VIEW_W / 2, panelY + panelH - 30);
  ctx.restore();
}

export function createRenderer(canvas, track) {
  const ctx = canvas.getContext('2d');
  const backdrop = buildBackdrop(track);

  // Camera: follow the player, clamped to the world with a small margin.
  function cameraFor(player, phase) {
    if (phase === 'title') {
      const scale = Math.min(VIEW_W / WORLD_WIDTH, VIEW_H / WORLD_HEIGHT);
      return { x: (VIEW_W - WORLD_WIDTH * scale) / 2, y: (VIEW_H - WORLD_HEIGHT * scale) / 2, scale };
    }
    const scale = 1;
    let x = VIEW_W / 2 - player.x * scale;
    let y = VIEW_H / 2 - player.y * scale;
    x = Math.max(VIEW_W - WORLD_WIDTH * scale - 40, Math.min(40, x));
    y = Math.max(VIEW_H - WORLD_HEIGHT * scale - 40, Math.min(40, y));
    return { x, y, scale };
  }

  function draw(view) {
    ctx.clearRect(0, 0, VIEW_W, VIEW_H);
    const cam = cameraFor(view.player, view.phase);
    ctx.save();
    ctx.translate(cam.x, cam.y);
    ctx.scale(cam.scale, cam.scale);
    ctx.drawImage(backdrop, 0, 0);
    // Skid marks under the cars.
    for (const car of view.cars) {
      for (const skid of car.skids) {
        ctx.strokeStyle = `rgba(20,20,24,${0.5 * skid.life})`;
        ctx.lineWidth = 7;
        ctx.beginPath();
        ctx.moveTo(skid.x1, skid.y1);
        ctx.lineTo(skid.x2, skid.y2);
        ctx.stroke();
      }
    }
    // Boost flames behind a boosting car.
    for (const car of view.cars) {
      if (car.boosting) {
        ctx.save();
        ctx.translate(car.x, car.y);
        ctx.rotate(car.angle);
        ctx.fillStyle = 'rgba(0,229,255,0.75)';
        ctx.beginPath();
        ctx.moveTo(-26, -8);
        ctx.lineTo(-44 - Math.random() * 10, 0);
        ctx.lineTo(-26, 8);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    }
    const sorted = [...view.cars].sort((a, b) => (a.isPlayer ? 1 : 0) - (b.isPlayer ? 1 : 0));
    for (const car of sorted) drawCar(ctx, car);
    ctx.restore();

    if (view.phase === 'title') drawTitle(ctx, view);
    if (view.phase === 'countdown') {
      drawHud(ctx, view);
      drawCountdown(ctx, view.countdownValue);
    }
    if (view.phase === 'racing') drawHud(ctx, view);
    if (view.phase === 'finished') drawResults(ctx, view);
    if (view.paused && (view.phase === 'racing' || view.phase === 'countdown')) {
      ctx.save();
      ctx.fillStyle = 'rgba(6, 20, 32, 0.6)';
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 64px "Trebuchet MS", Verdana, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('PAUSED', VIEW_W / 2, VIEW_H / 2);
      ctx.font = '24px "Trebuchet MS", Verdana, sans-serif';
      ctx.fillText('Press P to resume', VIEW_W / 2, VIEW_H / 2 + 50);
      ctx.restore();
    }
  }

  return { draw, formatTime };
}
