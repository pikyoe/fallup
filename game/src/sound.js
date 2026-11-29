// Every sound in Fallup is made on the spot with WebAudio: short oscillator bleeps, a tiny noise
// burst for breaking rock, and chords for a gem and the win. No files, no network, no library.

export class Sound {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
  }

  /** Create or wake the audio context; browsers only allow this after a gesture. */
  ensure() {
    if (this.ctx === null) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return null;
      this.ctx = new Ctx();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.22;
      this.master.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
    return this.ctx;
  }

  /** One shaped oscillator note. */
  tone(freq, duration, options = {}) {
    const ctx = this.ensure();
    if (ctx === null || this.muted) return;
    const { type = 'square', gain = 0.5, slide = 0, delay = 0 } = options;
    const start = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    if (slide !== 0) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), start + duration);
    env.gain.setValueAtTime(0.0001, start);
    env.gain.exponentialRampToValueAtTime(gain, start + 0.012);
    env.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    osc.connect(env);
    env.connect(this.master);
    osc.start(start);
    osc.stop(start + duration + 0.02);
  }

  /** A filtered noise burst, for rock and dirt giving way. */
  crunch(duration = 0.08, gain = 0.35) {
    const ctx = this.ensure();
    if (ctx === null || this.muted) return;
    const frames = Math.floor(ctx.sampleRate * duration);
    const buffer = ctx.createBuffer(1, frames, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < frames; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / frames) ** 2;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 900;
    filter.Q.value = 0.8;
    const env = ctx.createGain();
    env.gain.value = gain;
    source.connect(filter);
    filter.connect(env);
    env.connect(this.master);
    source.start();
  }

  mine(progress) {
    // A dull tick that rises as the block gives way.
    this.tone(160 + progress * 240, 0.05, { type: 'triangle', gain: 0.16 });
  }

  breakBlock() {
    this.crunch(0.11, 0.5);
    this.tone(120, 0.12, { type: 'triangle', gain: 0.18, slide: -40 });
  }

  place() {
    this.tone(320, 0.08, { type: 'square', gain: 0.22 });
    this.tone(180, 0.1, { type: 'triangle', gain: 0.2, delay: 0.03 });
  }

  jump() {
    this.tone(240, 0.1, { type: 'triangle', gain: 0.15, slide: 140 });
  }

  flip() {
    this.tone(180, 0.28, { type: 'sawtooth', gain: 0.14, slide: 520 });
    this.tone(90, 0.3, { type: 'sine', gain: 0.2, slide: 260, delay: 0.02 });
  }

  gem() {
    const notes = [523, 659, 784, 1046];
    notes.forEach((freq, i) => this.tone(freq, 0.2, { type: 'triangle', gain: 0.3, delay: i * 0.07 }));
  }

  hurt() {
    this.tone(320, 0.35, { type: 'sawtooth', gain: 0.3, slide: -240 });
    this.crunch(0.16, 0.4);
  }

  win() {
    const notes = [523, 659, 784, 1046, 1318];
    notes.forEach((freq, i) => this.tone(freq, 0.32, { type: 'triangle', gain: 0.32, delay: i * 0.11 }));
  }

  ui() {
    this.tone(660, 0.06, { type: 'square', gain: 0.14 });
  }

  lose() {
    this.tone(220, 0.5, { type: 'triangle', gain: 0.3, slide: -160 });
    this.tone(110, 0.6, { type: 'sine', gain: 0.25, slide: -60, delay: 0.1 });
  }
}
