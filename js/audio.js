/* Layerfall - tiny synth sound effects (Web Audio). No files. Rate-limited per sound. */
(function (LF) {
  'use strict';
  const Au = (LF.Audio = { ctx: null, master: null, on: true, last: {}, voices: 0 });
  /* Call from a tap or key press. iOS only lets sound start on touch END or click, and can leave it 'interrupted' after a call or app switch. */
  Au.unlock = function () {
    if (this.ctx) { if (this.ctx.state !== 'running' && this.ctx.state !== 'closed') { const p = this.ctx.resume(); if (p && p.catch) p.catch(() => {}); } return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain(); this.master.gain.value = 0.32; this.master.connect(this.ctx.destination);
    const len = this.ctx.sampleRate * 0.5, buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.noise = buf;
  };
  const GAP = { shot: 0.05, sniper: 0.06, kill: 0.035, boom: 0.06, arc: 0.07, drill: 0.07, frost: 0.2, fall: 0.08, land: 0.08, leak: 0.12, heal: 0.3, ui: 0.03, plate: 0.05, jam: 0.1, gate: 0.2 };
  function env(g, t, a, peak, dec) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + dec); }
  function tone(type, f0, f1, dur, vol, t0) {
    const c = Au.ctx, o = c.createOscillator(), g = c.createGain(), t = t0 || c.currentTime;
    o.type = type; o.frequency.setValueAtTime(f0, t); if (f1) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    env(g, t, 0.004, vol, dur); o.connect(g); g.connect(Au.master); o.start(t); o.stop(t + dur + 0.05);
  }
  function noise(dur, vol, filt, freq, t0) {
    const c = Au.ctx, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), t = t0 || c.currentTime;
    s.buffer = Au.noise; f.type = filt; f.frequency.value = freq; env(g, t, 0.004, vol, dur);
    s.connect(f); f.connect(g); g.connect(Au.master); s.start(t); s.stop(t + dur + 0.05);
  }
  Au.play = function (name, opt) {
    if (!this.on || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime, gap = GAP[name] || 0.04;
    if (this.last[name] && now - this.last[name] < gap) return;
    this.last[name] = now;
    const r = 1 + (Math.random() - 0.5) * 0.12;
    switch (name) {
      case 'shot': tone('square', 900 * r, 420, 0.05, 0.05); break;
      case 'sniper': noise(0.06, 0.2, 'highpass', 2500); tone('sine', 180 * r, 60, 0.12, 0.18); break;
      case 'flak': tone('square', 600 * r, 300, 0.04, 0.05); break;
      case 'boom': noise(0.28, 0.3, 'lowpass', 900); tone('sine', 90 * r, 40, 0.25, 0.35); break;
      case 'strike': noise(0.5, 0.45, 'lowpass', 700); tone('sine', 70, 30, 0.45, 0.5); break;
      case 'arc': noise(0.09, 0.14, 'bandpass', 3800 * r); tone('sawtooth', 1400 * r, 700, 0.06, 0.04); break;
      case 'drill': tone('sawtooth', 160 * r, 70, 0.14, 0.12); noise(0.1, 0.08, 'bandpass', 1200); break;
      case 'frost': tone('sine', 1500 * r, 1900, 0.18, 0.04); break;
      case 'kill': tone('triangle', 1300 * r, 1900, 0.05, 0.05); break;
      case 'bosskill': [0, 0.08, 0.16].forEach((d, i) => tone('triangle', 520 * [1, 1.26, 1.5][i], 0, 0.18, 0.12, now + d)); break;
      case 'fall': tone('sine', 700 * r, 180, 0.28, 0.09); break;
      case 'land': tone('sine', 160 * r, 90, 0.1, 0.12); break;
      case 'leak': tone('triangle', 320, 110, 0.35, 0.22); break;
      case 'wave': tone('triangle', 392, 0, 0.12, 0.1); tone('triangle', 523, 0, 0.16, 0.1, now + 0.1); break;
      case 'boss': tone('sawtooth', 110, 55, 0.7, 0.16); tone('sawtooth', 116, 58, 0.7, 0.12); break;
      case 'build': tone('square', 520, 0, 0.05, 0.06); tone('square', 780, 0, 0.06, 0.05, now + 0.05); break;
      case 'upgrade': [0, 0.05, 0.1].forEach((d, i) => tone('triangle', 520 * [1, 1.26, 1.5][i], 0, 0.08, 0.08, now + d)); break;
      case 'bolt': { const k = 1 + Math.min(14, Math.max(0, (opt || 1) - 1)) * 0.055; noise(0.05, 0.2, 'bandpass', 2100 * k); tone('triangle', 330 * k, 210 * k, 0.09, 0.14); tone('square', 990 * k, 0, 0.03, 0.02); break; }
      case 'finish': noise(0.06, 0.2, 'bandpass', 2600); tone('sine', 130, 60, 0.3, 0.2); [0, 0.07, 0.14, 0.24].forEach((d, i) => tone('triangle', 523 * [1, 1.26, 1.5, 2][i], 0, i === 3 ? 0.34 : 0.12, 0.11, now + d)); break;
      case 'sell': tone('triangle', 700, 350, 0.12, 0.08); break;
      case 'ability': noise(0.3, 0.12, 'bandpass', 1500); tone('sine', 300, 900, 0.25, 0.1); break;
      case 'freeze': tone('sine', 1200, 2400, 0.4, 0.07); noise(0.3, 0.06, 'highpass', 5000); break;
      case 'collapse': tone('sawtooth', 220, 55, 0.8, 0.14); noise(0.7, 0.1, 'lowpass', 600); break;
      case 'clear': tone('triangle', 660, 0, 0.08, 0.06); tone('triangle', 880, 0, 0.1, 0.06, now + 0.07); break;
      case 'win': [0, 0.1, 0.2, 0.32].forEach((d, i) => tone('triangle', 392 * [1, 1.26, 1.5, 2][i], 0, 0.22, 0.12, now + d)); break;
      case 'lose': [0, 0.14, 0.28].forEach((d, i) => tone('triangle', 330 * [1, 0.84, 0.66][i], 0, 0.3, 0.12, now + d)); break;
      case 'heal': tone('sine', 880, 1320, 0.12, 0.03); break;
      case 'jam': noise(0.16, 0.12, 'bandpass', 2600 * r); tone('sawtooth', 520 * r, 90, 0.22, 0.07); break;
      case 'shock': noise(0.35, 0.22, 'bandpass', 1300); tone('sawtooth', 300, 45, 0.5, 0.16); tone('square', 150, 40, 0.4, 0.07); break;
      case 'plate': tone('triangle', 2100 * r, 1500, 0.07, 0.07); tone('sine', 3300 * r, 0, 0.05, 0.03); break;
      case 'crack': noise(0.4, 0.26, 'highpass', 2400); [0, 0.05, 0.11].forEach((d, i) => tone('triangle', 1900 - i * 420, 500, 0.16, 0.07, now + d)); break;
      case 'shell': tone('sine', 260, 780, 0.35, 0.09); tone('triangle', 390, 1170, 0.35, 0.05); break;
      case 'jump': tone('sine', 1400, 180, 0.4, 0.12); tone('sawtooth', 90, 320, 0.4, 0.07); noise(0.25, 0.08, 'bandpass', 1800); break;
      case 'gate': tone('square', opt ? 190 : 120, opt ? 260 : 70, 0.07, 0.035); noise(0.05, 0.05, 'lowpass', 1200); break;
      case 'ui': tone('square', 1000, 0, 0.025, 0.03); break;
      case 'deny': tone('square', 200, 150, 0.08, 0.06); break;
      default: break;
    }
  };
  Au.fromEvents = function (events) {
    for (const v of events) {
      switch (v.e) {
        case 'shot': this.play(v.t.type === 'sniper' ? 'sniper' : v.t.type === 'flak' ? 'flak' : 'shot'); break;
        case 'arc': this.play('arc'); break;
        case 'drill': this.play('drill'); break;
        case 'boom': this.play(v.kind === 'strike' ? 'strike' : 'boom'); break;
        case 'kill': this.play(v.boss ? 'bosskill' : 'kill'); break;
        case 'fall': this.play('fall'); break;
        case 'land': this.play('land'); break;
        case 'leak': this.play('leak'); break;
        case 'wave': this.play(v.boss ? 'boss' : 'wave'); break;
        case 'clear': this.play('clear'); break;
        case 'build': this.play('build'); break;
        case 'upgrade': this.play('upgrade'); break;
        case 'sell': this.play('sell'); break;
        case 'heal': this.play('heal'); break;
        case 'pulse': if (v.t.type === 'frost') this.play('frost'); break;
        case 'jam': if (v.boss || v.ts.length) this.play(v.boss ? 'shock' : 'jam'); break;
        case 'plate': case 'crack': case 'shell': case 'jump': this.play(v.e); break;
        case 'gate': if (LF.R && LF.R.view.hand === v.layer) this.play('gate', v.open); break;
        case 'ability': this.play(v.name === 'freeze' ? 'freeze' : v.name === 'collapse' ? 'collapse' : 'ability'); break;
        case 'end': this.play(v.won ? 'win' : 'lose'); break;
        default: break;
      }
    }
  };
})(window.LF);
