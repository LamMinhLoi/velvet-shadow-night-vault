// Tiny WebAudio synth: no audio files, no network. Starts on first user gesture.
export class SoundBank {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.ambientNodes = [];
  }
  ensure() {
    if (this.ctx || this.muted) return;
    try {
      this.ctx = new (window.AudioContext || window.webkitAudioContext)();
      this.startAmbient();
    } catch { this.ctx = null; }
  }
  toggleMute() {
    this.muted = !this.muted;
    if (this.ctx) this.muted ? this.ctx.suspend() : this.ctx.resume();
    return this.muted;
  }
  startAmbient() {
    const ctx = this.ctx;
    const gain = ctx.createGain();
    gain.gain.value = 0.035;
    gain.connect(ctx.destination);
    for (const freq of [55, 82.4, 110]) {
      const osc = ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.value = freq;
      osc.connect(gain);
      osc.start();
      this.ambientNodes.push(osc);
    }
  }
  tone(freq, dur = 0.15, type = "sine", vol = 0.12, slideTo = null) {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, ctx.currentTime + dur);
    gain.gain.setValueAtTime(vol, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
    osc.connect(gain).connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + dur);
  }
  coin() { this.tone(1560, 0.18, "triangle", 0.10, 2090); }
  keycard() { this.tone(880, 0.12, "triangle", 0.12); setTimeout(() => this.tone(1318, 0.2, "triangle", 0.12), 90); }
  alert() { this.tone(392, 0.25, "sawtooth", 0.06, 587); }
  caught() { this.tone(220, 0.6, "sawtooth", 0.10, 110); }
  win() { [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => this.tone(f, 0.28, "triangle", 0.11), i * 120)); }
  step(sneak) { this.tone(sneak ? 90 : 70, 0.05, "sine", sneak ? 0.012 : 0.03); }
}
