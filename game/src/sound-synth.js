// Synthesised sound for The Ninth Lantern: no audio files, every tone
// is built with WebAudio oscillators and filtered noise. The context is
// created on the first user gesture, as browsers require.

export class LanternSound {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
    this.ambientNodes = [];
  }

  ensureStarted() {
    if (this.ctx) {
      if (this.ctx.state === "suspended") this.ctx.resume();
      return;
    }
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return;
    this.ctx = new AudioCtor();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.5;
    this.master.connect(this.ctx.destination);
    this.startAmbientDrone();
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  }

  startAmbientDrone() {
    // Two detuned low sines and slow-filtered noise: flooded stone air.
    const ctx = this.ctx;
    const gain = ctx.createGain();
    gain.gain.value = 0.035;
    gain.connect(this.master);
    for (const freq of [55, 82.5]) {
      const osc = ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.value = freq;
      osc.connect(gain);
      osc.start();
      this.ambientNodes.push(osc);
    }
    const noise = this.noiseSource(2);
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 240;
    const noiseGain = ctx.createGain();
    noiseGain.gain.value = 0.16;
    noise.connect(filter).connect(noiseGain).connect(gain);
    noise.start();
    this.ambientNodes.push(noise);
  }

  noiseSource(seconds) {
    const ctx = this.ctx;
    const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * seconds), ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    return source;
  }

  tone(freqFrom, freqTo, seconds, type, volume, delay = 0) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const start = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqFrom, start);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqTo), start + seconds);
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(volume, start + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
    osc.connect(gain).connect(this.master);
    osc.start(start);
    osc.stop(start + seconds + 0.05);
  }

  footstep(sprinting) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const source = this.noiseSource(0.12);
    source.loop = false;
    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = sprinting ? 620 : 430;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(sprinting ? 0.16 : 0.1, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.11);
    source.connect(filter).connect(gain).connect(this.master);
    source.start();
  }

  bumpWall() {
    this.tone(120, 70, 0.09, "triangle", 0.12);
  }

  chalkMark() {
    this.tone(1800, 900, 0.07, "sawtooth", 0.025);
  }

  flareBurst() {
    this.tone(300, 1400, 0.35, "sawtooth", 0.06);
    this.tone(900, 2400, 0.4, "sine", 0.08, 0.03);
  }

  echoPing() {
    this.tone(1180, 1180, 0.5, "sine", 0.1);
    this.tone(1770, 1770, 0.35, "sine", 0.04, 0.05);
  }

  shardPickup(count) {
    const base = 660 + count * 90;
    this.tone(base, base, 0.16, "sine", 0.14);
    this.tone(base * 1.5, base * 1.5, 0.22, "sine", 0.1, 0.07);
  }

  supplyPickup() {
    this.tone(520, 780, 0.14, "triangle", 0.12);
  }

  gateUnlocked() {
    for (const [i, freq] of [392, 523, 659, 784].entries()) {
      this.tone(freq, freq, 0.4, "triangle", 0.13, i * 0.11);
    }
  }

  wardenSting() {
    this.tone(196, 98, 0.5, "sawtooth", 0.16);
    this.tone(208, 104, 0.5, "sawtooth", 0.12, 0.02);
  }

  depthCleared() {
    for (const [i, freq] of [523, 659, 784, 1047].entries()) {
      this.tone(freq, freq, 0.45, "sine", 0.13, i * 0.12);
    }
  }

  tideLost() {
    for (const [i, freq] of [392, 330, 262, 196].entries()) {
      this.tone(freq, freq * 0.94, 0.5, "triangle", 0.13, i * 0.16);
    }
  }

  victoryChime() {
    for (const [i, freq] of [523, 659, 784, 1047, 1319, 1568].entries()) {
      this.tone(freq, freq, 0.6, "sine", 0.12, i * 0.13);
    }
  }
}
