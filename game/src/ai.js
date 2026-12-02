// ai.js — the rival drivers and the autopilot used for screenshot mode.
// A driver looks at a point a little way ahead on the racing line, steers
// towards it, and brakes when the road ahead bends sharply. Each rival has
// its own pace and its own offset from the racing line, so the field spreads
// out instead of driving in a train. A car that has run off the road aims
// back at the nearest point of the circuit instead of cutting the corner.

import { nearestOnTrack } from './track.js';

// How far ahead of the car, in lap fractions, the driver aims.
const LOOKAHEAD = 0.022;

function angleDifference(from, to) {
  let d = to - from;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

// Steer/throttle for a car that follows the racing line. `pace` scales the
// top speed (0.9 is a gentle rival, 1.0 a quick one); `offset` shifts the
// target sideways off the centreline in pixels.
export function driveLine(car, track, pace, offset, dt) {
  void dt;
  // Off the road: head straight back to the nearest point of the circuit
  // instead of aiming at the lookahead point across the infield.
  const near = nearestOnTrack(track, car.x, car.y);
  let tx;
  let ty;
  if (near.dist > track.halfWidth * 0.7) {
    tx = near.sample.x;
    ty = near.sample.y;
  } else {
    const targetFraction = (car.lastProgress + LOOKAHEAD + 1) % 1;
    const targetIndex = Math.floor(targetFraction * track.total) % track.total;
    const target = track.samples[targetIndex];
    // Shift the aim point sideways so rivals hold their own line.
    const nx = Math.cos(target.angle + Math.PI / 2) * offset;
    const ny = Math.sin(target.angle + Math.PI / 2) * offset;
    tx = target.x + nx;
    ty = target.y + ny;
  }

  const desired = Math.atan2(ty - car.y, tx - car.x);
  const diff = angleDifference(car.angle, desired);
  const steer = Math.max(-1, Math.min(1, diff * 2.2));

  // Look further ahead: a sharp bend coming up means braking early.
  const targetFraction = (car.lastProgress + LOOKAHEAD + 1) % 1;
  const targetIndex = Math.floor(targetFraction * track.total) % track.total;
  const target = track.samples[targetIndex];
  const farFraction = (car.lastProgress + 0.055 + 1) % 1;
  const farIndex = Math.floor(farFraction * track.total) % track.total;
  const bend = Math.abs(angleDifference(target.angle, track.samples[farIndex].angle));
  let throttle = 1;
  if (bend > 0.55 && Math.abs(car.speed) > 300) throttle = 0.25;
  else if (bend > 0.35 && Math.abs(car.speed) > 380) throttle = 0.6;

  // Rubber-band a touch, so the race stays close for a whole race.
  const paceScale = pace;

  return { throttle: throttle * paceScale, steer, boost: false };
}

// The autopilot drives the player's car in screenshot mode, with a human
// pace and a centred line. It is the same driver the rivals use.
export function autopilot(car, track) {
  return driveLine(car, track, 0.97, 0, 1 / 60);
}

// Progress of a car in whole-race terms, for the rubber-band: laps done
// plus progress inside the lap, so a car a lap down reads a full lap behind.
export function raceProgress(car) {
  return (car.lap - 1) + car.lapProgress + car.nextCheckpoint * 0.001;
}

export function paceForRival(rival, player, basePace) {
  const gap = raceProgress(player) - raceProgress(rival);
  if (gap > 0.25) return Math.min(1.05, basePace + 0.06); // catch up
  if (gap < -0.25) return Math.max(0.88, basePace - 0.05); // don't run away
  return basePace;
}
