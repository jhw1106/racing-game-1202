// audio.js — every sound is synthesised with WebAudio: an engine hum that
// rises with speed, a skid hiss, countdown beeps and a lap chime. No audio
// files, no network. The context starts on the first key press or click.
export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.engineOsc1 = null;
    this.engineOsc2 = null;
    this.engineGain = null;
    this.skidGain = null;
    this.started = false;
  }

  ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.startEngineLoop();
  }

  startEngineLoop() {
    const ctx = this.ctx;
    this.engineGain = ctx.createGain();
    this.engineGain.gain.value = 0;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 900;
    this.engineOsc1 = ctx.createOscillator();
    this.engineOsc1.type = 'sawtooth';
    this.engineOsc1.frequency.value = 60;
    this.engineOsc2 = ctx.createOscillator();
    this.engineOsc2.type = 'square';
    this.engineOsc2.frequency.value = 90;
    const g2 = ctx.createGain();
    g2.gain.value = 0.4;
    this.engineOsc1.connect(filter);
    this.engineOsc2.connect(g2);
    g2.connect(filter);
    filter.connect(this.engineGain);
    this.engineGain.connect(ctx.destination);
    this.engineOsc1.start();
    this.engineOsc2.start();

    // Skid: looped white noise through a band-pass filter.
    const len = ctx.sampleRate;
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;
    const band = ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = 1100;
    band.Q.value = 0.8;
    this.skidGain = ctx.createGain();
    this.skidGain.gain.value = 0;
    noise.connect(band);
    band.connect(this.skidGain);
    this.skidGain.connect(ctx.destination);
    noise.start();
    this.started = true;
  }

  // Called every frame while racing: engine pitch follows speed, skid
  // volume follows drifting or sliding on grass.
  update(speedKmh, drifting, offTrack, racing) {
    if (!this.ctx || !this.started) return;
    const t = this.ctx.currentTime;
    const target = this.muted ? 0 : racing ? 0.05 + (speedKmh / 240) * 0.075 : 0.02;
    this.engineGain.gain.setTargetAtTime(target, t, 0.08);
    const freq = 55 + (speedKmh / 240) * 165;
    this.engineOsc1.frequency.setTargetAtTime(freq, t, 0.06);
    this.engineOsc2.frequency.setTargetAtTime(freq * 1.5 + 3, t, 0.06);
    const skid = this.muted ? 0 : drifting || offTrack ? 0.06 : 0;
    this.skidGain.gain.setTargetAtTime(skid, t, 0.05);
  }

  beep(freq, duration, when = 0) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime + when;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.16, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + duration);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + duration + 0.02);
  }

  countdownBeep(final) {
    this.beep(final ? 880 : 440, final ? 0.5 : 0.22);
  }

  lapChime() {
    this.beep(660, 0.16);
    this.beep(990, 0.3, 0.14);
  }

  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }
}
