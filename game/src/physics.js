// physics.js — arcade car physics shared by the player and the AI field.
// A car has a position, a heading and a forward speed; steering turns the
// heading, the road (or the grass) decides how fast it may go, and hard
// steering at speed throws the tail out into a drift.

import { nearestOnTrack, progressDelta } from './track.js';

export const PLAYER_TOP_SPEED = 420; // px/s, about 230 km/h on the HUD
export const AI_TOP_SPEED = 405;
export const ACCEL = 400;
export const BRAKE = 780;
export const REVERSE_TOP = 190;
export const GRASS_TOP_SPEED = 230;
export const CAR_RADIUS = 17;

export function createCar(options) {
  return {
    name: options.name,
    color: options.color,
    accent: options.accent,
    number: options.number,
    isPlayer: !!options.isPlayer,
    x: options.x,
    y: options.y,
    angle: options.angle,
    speed: 0,
    // Sideways slide kept separate from forward speed: it decays on grip.
    slideX: 0,
    slideY: 0,
    offTrack: false,
    drifting: false,
    boosting: false,
    boost: 100, // boost meter, 0..100, refills slowly on the road
    lap: 1,
    nextCheckpoint: 0,
    lapProgress: 0, // accumulated progress inside the current lap, 0..1
    lastProgress: 0,
    finished: false,
    finishTime: null,
    lapTimes: [],
    lapStartTime: 0,
    bestLap: null,
    wrongWay: false,
    wrongWayTimer: 0,
    // Skid marks the renderer draws: {x1,y1,x2,y2,life}
    skids: [],
  };
}

function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

// One physics step. `input` is { throttle: -1..1, steer: -1..1, boost: bool }.
// `track` is the built circuit; `now` is the race clock in seconds.
export function updateCar(car, input, track, dt, now) {
  const near = nearestOnTrack(track, car.x, car.y);
  car.offTrack = near.dist > track.halfWidth - 8;

  const topSpeed = car.isPlayer ? PLAYER_TOP_SPEED : AI_TOP_SPEED;
  const roadTop = car.offTrack ? GRASS_TOP_SPEED : topSpeed;

  // Throttle / brake / reverse.
  if (input.throttle > 0) {
    car.speed += ACCEL * input.throttle * dt * (car.offTrack ? 0.55 : 1);
  } else if (input.throttle < 0) {
    if (car.speed > 12) car.speed -= BRAKE * dt;
    else car.speed -= ACCEL * 0.45 * dt;
  }
  // Drag and rolling resistance; grass drags much harder.
  car.speed -= car.speed * (car.offTrack ? 0.9 : 0.22) * dt;
  if (car.speed > roadTop) car.speed = Math.max(roadTop, car.speed - 900 * dt);
  if (car.speed < -REVERSE_TOP) car.speed = -REVERSE_TOP;

  // Boost pad burst, paid for from the boost meter.
  car.boosting = false;
  if (input.boost && car.boost > 1 && car.speed > 40) {
    car.speed += 320 * dt;
    car.boost = Math.max(0, car.boost - 34 * dt);
    car.boosting = true;
  } else if (!car.offTrack) {
    car.boost = Math.min(100, car.boost + 4 * dt);
  }

  // Steering: sharper at low speed, gentler flat-out, reversed when reversing.
  const speedFactor = clamp(Math.abs(car.speed) / 260, 0, 1);
  const turnRate = (2.9 - 1.5 * speedFactor) * (car.speed >= 0 ? 1 : -1);
  const steerAmount = input.steer * turnRate * dt * clamp(Math.abs(car.speed) / 60, 0, 1);
  car.angle += steerAmount;

  // Drift: hard steering at speed slides the tail out and leaves marks.
  const wantDrift = Math.abs(input.steer) > 0.72 && Math.abs(car.speed) > 300 && !car.offTrack;
  car.drifting = wantDrift;
  if (wantDrift) {
    const side = Math.sign(input.steer);
    const nx = Math.cos(car.angle + side * Math.PI / 2);
    const ny = Math.sin(car.angle + side * Math.PI / 2);
    car.slideX += nx * 260 * dt;
    car.slideY += ny * 260 * dt;
    car.speed -= 26 * dt; // drifting scrubs a little speed
  }

  // Move: forward speed plus the decaying sideways slide.
  const prevX = car.x;
  const prevY = car.y;
  car.x += Math.cos(car.angle) * car.speed * dt + car.slideX * dt;
  car.y += Math.sin(car.angle) * car.speed * dt + car.slideY * dt;
  const grip = car.offTrack ? 0.86 : 0.94;
  car.slideX *= Math.pow(grip, dt * 60);
  car.slideY *= Math.pow(grip, dt * 60);

  if (wantDrift) {
    car.skids.push({ x1: prevX, y1: prevY, x2: car.x, y2: car.y, life: 1 });
  }
  for (let i = car.skids.length - 1; i >= 0; i--) {
    car.skids[i].life -= dt * 0.28;
    if (car.skids[i].life <= 0) car.skids.splice(i, 1);
  }
  if (car.skids.length > 240) car.skids.splice(0, car.skids.length - 240);

  // Lap progress: accumulate the wrapped progress delta, clamped so a
  // jump across the map (or a respawn) cannot fake a lap. The wrap-aware
  // delta lets the counter pass 1.0 exactly as the car crosses the line.
  const rawDelta = near.progress - car.lastProgress;
  const delta = progressDelta(car.lastProgress, near.progress);
  if (Math.abs(rawDelta) < 0.5) {
    car.lapProgress = clamp(car.lapProgress + clamp(delta, -0.03, 0.03), 0, 1.2);
  }
  car.lastProgress = near.progress;

  // Wrong way: sustained backwards progress while moving forwards.
  if (delta < -0.0004 && car.speed > 60) {
    car.wrongWayTimer += dt;
  } else {
    car.wrongWayTimer = Math.max(0, car.wrongWayTimer - dt * 2);
  }
  car.wrongWay = car.wrongWayTimer > 0.9;

  // Checkpoint gates: must pass within range, in order.
  const gate = track.checkpoints[car.nextCheckpoint];
  if (gate) {
    const dx = car.x - gate.point.x;
    const dy = car.y - gate.point.y;
    if (dx * dx + dy * dy < 170 * 170) {
      car.nextCheckpoint++;
    }
  }

  // Finish line: a full lap of accumulated progress with every gate
  // passed closes the lap.
  if (car.nextCheckpoint >= track.checkpoints.length && car.lapProgress >= 1) {
    const lapTime = now - car.lapStartTime;
    car.lapTimes.push(lapTime);
    if (car.bestLap === null || lapTime < car.bestLap) car.bestLap = lapTime;
    car.lap++;
    car.nextCheckpoint = 0;
    car.lapProgress = 0;
    car.lapStartTime = now;
    car.lastProgress = near.progress;
    return 'lap';
  }
  return null;
}

// Push two overlapping cars apart so the field cannot stack up.
export function separateCars(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const d = Math.hypot(dx, dy);
  const min = CAR_RADIUS * 2;
  if (d > 0.01 && d < min) {
    const push = (min - d) / 2;
    const nx = dx / d;
    const ny = dy / d;
    a.x -= nx * push;
    a.y -= ny * push;
    b.x += nx * push;
    b.y += ny * push;
    const exchange = (a.speed - b.speed) * 0.25;
    a.speed -= exchange;
    b.speed += exchange;
  }
}

// Race standing: finished cars first, then lap, then checkpoint, then progress.
export function raceOrder(cars) {
  return [...cars].sort((a, b) => {
    if (a.finished !== b.finished) return a.finished ? -1 : 1;
    if (a.finishTime !== null && b.finishTime !== null) return a.finishTime - b.finishTime;
    if (a.lap !== b.lap) return b.lap - a.lap;
    if (a.nextCheckpoint !== b.nextCheckpoint) return b.nextCheckpoint - a.nextCheckpoint;
    return b.lapProgress - a.lapProgress;
  });
}
