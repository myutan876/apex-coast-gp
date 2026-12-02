// game.js — the race itself: phases (title, countdown, racing, finished),
// the four-car grid, lap and finish detection, the countdown, pause and
// restart. It owns no drawing and no sound; it asks render.js and audio.js.

import { buildTrack, LAP_COUNT } from './track.js';
import { createCar, updateCar, separateCars, raceOrder } from './physics.js';
import { driveLine, paceForRival, autopilot } from './ai.js';
import { SoundEngine } from './audio.js';
import { createRenderer } from './render.js';

function raceProgressOf(car) {
  return (car.lap - 1) + car.lapProgress;
}

const COUNTDOWN_STEP = 0.8; // seconds per light

const RIVALS = [
  { name: 'Marina', color: '#2e7de6', accent: '#174a94', number: 7, pace: 0.97, offset: -30 },
  { name: 'Kai', color: '#ffc93e', accent: '#c78d12', number: 12, pace: 0.94, offset: 28 },
  { name: 'Sora', color: '#9b59d0', accent: '#5e2f86', number: 23, pace: 0.91, offset: 0 },
];

function gridSlot(track, slot) {
  // Slots sit just behind the start line, two abreast, player at the back
  // so the opening lap is a fight through the field.
  const fraction = (0.992 - slot * 0.006 + 1) % 1;
  const point = track.at(fraction);
  const lateral = slot % 2 === 0 ? -34 : 34;
  const nx = Math.cos(point.angle + Math.PI / 2) * lateral;
  const ny = Math.sin(point.angle + Math.PI / 2) * lateral;
  return { x: point.x + nx, y: point.y + ny, angle: point.angle, progress: fraction };
}

export class RaceGame {
  constructor(canvas) {
    this.track = buildTrack();
    this.renderer = createRenderer(canvas, this.track);
    this.sound = new SoundEngine();
    this.phase = 'title';
    this.raceTime = 0;
    this.countdown = 0;
    this.countdownValue = 3;
    this.countdownBeeped = 0;
    this.paused = false;
    this.message = null;
    this.messageUntil = 0;
    this.results = null;
    this.cars = [];
    this.player = null;
    this.placeCarsOnGrid();
  }

  placeCarsOnGrid() {
    const defs = [
      { name: 'You', color: '#ff4757', accent: '#a91f2c', number: 1, isPlayer: true },
      ...RIVALS,
    ];
    this.cars = defs.map((def, i) => {
      const slot = gridSlot(this.track, i);
      const car = createCar({
        name: def.name,
        color: def.color,
        accent: def.accent,
        number: def.number,
        isPlayer: !!def.isPlayer,
        x: slot.x,
        y: slot.y,
        angle: slot.angle,
      });
      car.lastProgress = slot.progress;
      car.lapStartTime = 0;
      car.pace = def.pace ?? 1;
      car.offset = def.offset ?? 0;
      return car;
    });
    this.player = this.cars[0];
  }

  startRace() {
    this.placeCarsOnGrid();
    this.phase = 'countdown';
    this.raceTime = 0;
    this.countdown = 0;
    this.countdownValue = 3;
    this.countdownBeeped = 0;
    this.message = null;
    this.results = null;
  }

  // Skip the countdown (screenshot mode): the lights are already out.
  startRacingNow() {
    this.startRace();
    this.phase = 'racing';
  }

  finishRace() {
    this.phase = 'finished';
    const order = raceOrder(this.cars);
    // The race ends when the player crosses the line, so a rival still on
    // its last lap shows its gap to the winner instead of a finish time.
    const winnerTime = this.player.finishTime ?? this.raceTime;
    const secondsPerLap = winnerTime / LAP_COUNT;
    this.results = order.map((car) => {
      if (car.finishTime !== null) {
        return { car, timeText: this.renderer.formatTime(car.finishTime) };
      }
      const lapsToGo = LAP_COUNT - raceProgressOf(car);
      return { car, timeText: `+${(lapsToGo * secondsPerLap).toFixed(1)}s` };
    });
    this.sound.fanfare();
    this.sound.updateEngine(0, false, false);
  }

  togglePause() {
    if (this.phase !== 'racing' && this.phase !== 'countdown') return;
    this.paused = !this.paused;
  }

  toggleMute() {
    this.sound.setMuted(!this.sound.muted);
  }

  showMessage(text, seconds) {
    this.message = text;
    this.messageUntil = this.raceTime + seconds;
  }

  update(dt, input) {
    if (this.paused) return;

    if (this.phase === 'countdown') {
      this.countdown += dt;
      const step = Math.floor(this.countdown / COUNTDOWN_STEP);
      if (step !== this.countdownBeeped) {
        this.countdownBeeped = step;
        if (step < 3) {
          this.countdownValue = 3 - step;
          this.sound.countdownTick(false);
        }
      }
      if (this.countdown >= COUNTDOWN_STEP * 3) {
        this.phase = 'racing';
        this.countdownValue = 'GO!';
        this.sound.countdownTick(true);
        this.showMessage('GO!', 0.9);
      }
      return;
    }

    if (this.phase !== 'racing') return;

    this.raceTime += dt;
    if (this.message && this.raceTime > this.messageUntil) this.message = null;

    const playerInput = input;
    for (const car of this.cars) {
      let event = null;
      if (car.isPlayer) {
        event = updateCar(car, playerInput, this.track, dt, this.raceTime);
      } else if (!car.finished) {
        const pace = paceForRival(car, this.player, car.pace);
        const aiInput = driveLine(car, this.track, pace, car.offset, dt);
        event = updateCar(car, aiInput, this.track, dt, this.raceTime);
      }
      if (event === 'lap') {
        if (car.lap > LAP_COUNT && !car.finished) {
          car.finished = true;
          car.finishTime = this.raceTime;
        } else if (car.isPlayer) {
          this.sound.lapChime();
          if (car.lap === LAP_COUNT) this.showMessage('FINAL LAP!', 2.2);
          else this.showMessage(`LAP ${car.lap}`, 1.4);
        }
      }
    }

    // Keep the field from stacking: simple pairwise separation.
    for (let i = 0; i < this.cars.length; i++) {
      for (let j = i + 1; j < this.cars.length; j++) {
        separateCars(this.cars[i], this.cars[j]);
      }
    }

    // Player finishes: the race ends once the player crosses the line.
    if (this.player.finished) {
      this.finishRace();
      return;
    }

    // Safety net: if every rival finished long before the player, keep
    // racing — the player still gets their own finish.
    this.sound.updateEngine(
      Math.abs(this.player.speed) / 420,
      this.player.drifting,
      true,
    );
  }

  // Drive the player's car with the autopilot for `seconds` of race time.
  // Screenshot mode uses this to stage a mid-race or finished frame.
  simulate(seconds, dt = 1 / 60) {
    const steps = Math.round(seconds / dt);
    for (let i = 0; i < steps; i++) {
      if (this.phase === 'finished') break;
      if (this.phase === 'racing') {
        this.update(dt, autopilot(this.player, this.track));
      } else {
        break;
      }
    }
  }

  view() {
    return {
      phase: this.phase,
      track: this.track,
      cars: this.cars,
      player: this.player,
      raceTime: this.raceTime,
      countdownValue: this.countdownValue,
      message: this.message,
      results: this.results,
      order: raceOrder(this.cars),
      paused: this.paused,
    };
  }

  draw() {
    this.renderer.draw(this.view());
  }
}
