// audio.js — all sound is synthesised with WebAudio oscillators, so the
// game needs no audio files: an engine hum that follows speed, a countdown
// beep, a checkpoint chime and a finish fanfare. Nothing is created until
// the player first interacts, so the browser's autoplay rules stay happy.

export class SoundEngine {
  constructor() {
    this.context = null;
    this.engineOsc = null;
    this.engineGain = null;
    this.skidGain = null;
    this.muted = false;
    this.started = false;
  }

  // Call from a user gesture (key press or click). Safe to call repeatedly.
  unlock() {
    if (this.started) {
      if (this.context && this.context.state === 'suspended') this.context.resume();
      return;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.context = new AC();
      this.started = true;
      // Engine: a sawtooth through a low-pass, its pitch following speed.
      this.engineOsc = this.context.createOscillator();
      this.engineOsc.type = 'sawtooth';
      this.engineOsc.frequency.value = 55;
      const filter = this.context.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 620;
      this.engineGain = this.context.createGain();
      this.engineGain.gain.value = 0;
      this.engineOsc.connect(filter).connect(this.engineGain).connect(this.context.destination);
      this.engineOsc.start();
      // Skid: looped white noise through a band-pass, faded in on drift.
      const noise = this.context.createBuffer(1, this.context.sampleRate, this.context.sampleRate);
      const data = noise.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      const src = this.context.createBufferSource();
      src.buffer = noise;
      src.loop = true;
      const band = this.context.createBiquadFilter();
      band.type = 'bandpass';
      band.frequency.value = 900;
      this.skidGain = this.context.createGain();
      this.skidGain.gain.value = 0;
      src.connect(band).connect(this.skidGain).connect(this.context.destination);
      src.start();
    } catch {
      this.context = null;
    }
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.engineGain) this.engineGain.gain.value = 0;
    if (this.skidGain) this.skidGain.gain.value = 0;
  }

  // Called every frame while racing: speed01 is 0..1, drifting is a bool.
  updateEngine(speed01, drifting, racing) {
    if (!this.context || this.muted) return;
    const t = this.context.currentTime;
    const target = racing ? 0.035 + speed01 * 0.05 : 0;
    this.engineGain.gain.setTargetAtTime(target, t, 0.08);
    this.engineOsc.frequency.setTargetAtTime(52 + speed01 * 165 + (drifting ? 22 : 0), t, 0.06);
    this.skidGain.gain.setTargetAtTime(drifting && racing ? 0.05 : 0, t, 0.05);
  }

  beep(freq, duration, type = 'sine', volume = 0.16) {
    if (!this.context || this.muted) return;
    const t = this.context.currentTime;
    const osc = this.context.createOscillator();
    const gain = this.context.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(volume, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + duration);
    osc.connect(gain).connect(this.context.destination);
    osc.start(t);
    osc.stop(t + duration + 0.02);
  }

  countdownTick(final) {
    this.beep(final ? 880 : 440, final ? 0.45 : 0.16, 'square', 0.12);
  }

  checkpointChime() {
    this.beep(660, 0.1, 'sine', 0.14);
    setTimeout(() => this.beep(990, 0.16, 'sine', 0.14), 90);
  }

  lapChime() {
    this.beep(523, 0.12, 'triangle', 0.16);
    setTimeout(() => this.beep(784, 0.2, 'triangle', 0.16), 110);
  }

  fanfare() {
    const notes = [523, 659, 784, 1047, 784, 1047];
    notes.forEach((freq, i) => {
      setTimeout(() => this.beep(freq, 0.28, 'triangle', 0.18), i * 140);
    });
  }
}
