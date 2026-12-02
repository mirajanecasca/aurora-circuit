// Procedural sound: everything is synthesised with WebAudio, no audio files.
// The context is created on the first key press or click, so a silent page
// load (and a screenshot run) makes no sound at all.

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.engineOsc = null;
    this.engineOsc2 = null;
    this.engineGain = null;
    this.noiseGain = null;
    this.muted = false;
  }

  ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.engineOsc = this.ctx.createOscillator();
      this.engineOsc.type = 'sawtooth';
      this.engineOsc2 = this.ctx.createOscillator();
      this.engineOsc2.type = 'square';
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 900;
      this.engineGain = this.ctx.createGain();
      this.engineGain.gain.value = 0;
      this.engineOsc.connect(filter);
      this.engineOsc2.connect(filter);
      filter.connect(this.engineGain);
      this.engineGain.connect(this.ctx.destination);
      this.engineOsc.start();
      this.engineOsc2.start();
      // Skid: looped noise through a band-pass.
      const len = this.ctx.sampleRate;
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
      const noise = this.ctx.createBufferSource();
      noise.buffer = buf;
      noise.loop = true;
      const band = this.ctx.createBiquadFilter();
      band.type = 'bandpass';
      band.frequency.value = 1100;
      band.Q.value = 1.2;
      this.noiseGain = this.ctx.createGain();
      this.noiseGain.gain.value = 0;
      noise.connect(band);
      band.connect(this.noiseGain);
      this.noiseGain.connect(this.ctx.destination);
      noise.start();
    } catch {
      this.ctx = null;
    }
  }

  /** Call every frame with the player's speed ratio and drift state. */
  update(speedRatio, drifting, racing) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const freq = 55 + speedRatio * 175;
    this.engineOsc.frequency.setTargetAtTime(freq, t, 0.05);
    this.engineOsc2.frequency.setTargetAtTime(freq * 1.5 + 3, t, 0.05);
    this.engineGain.gain.setTargetAtTime(racing ? 0.035 + speedRatio * 0.05 : 0, t, 0.08);
    this.noiseGain.gain.setTargetAtTime(drifting ? 0.05 : 0, t, 0.05);
  }

  beep(freq, dur, when = 0, type = 'sine', vol = 0.16) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime + when;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  countdownBeep(final) {
    this.beep(final ? 880 : 440, final ? 0.5 : 0.18, 0, 'square', 0.12);
  }

  lapChime() {
    this.beep(660, 0.12, 0, 'sine', 0.14);
    this.beep(880, 0.2, 0.12, 'sine', 0.14);
  }

  fanfare() {
    [523, 659, 784, 1047].forEach((f, i) => this.beep(f, 0.28, i * 0.13, 'triangle', 0.16));
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.ctx) {
      const t = this.ctx.currentTime;
      this.engineGain.gain.setTargetAtTime(0, t, 0.02);
      this.noiseGain.gain.setTargetAtTime(0, t, 0.02);
    }
    return this.muted;
  }
}
