/* Sound is off until somebody asks for it. Everything is synthesised: there are no audio files. */
import { store } from './stage.js';

class Sound {
  constructor() { this.want = store.get('sound', false); this.on = false; this.subs = new Set(); }
  _boot() {
    if (this.ctx) return;
    const Ctx = window.AudioContext || window.webkitAudioContext; if (!Ctx) return;
    const c = (this.ctx = new Ctx());
    /* Nobody looks: every sound rests, or the hiss of a spray can would go on in a tab in the background. Only a beat plays on (sound.plays, ARRAY).
       And a phone call or a locked screen takes the sound away from an iPhone's page for good, unless somebody asks for it again: the next look does, and the next touch */
    const again = () => { if (this.want && !document.hidden) c.resume().catch(() => {}); };   // always: right after a look away it may still say that it is running
    document.addEventListener('visibilitychange', () => { if (!document.hidden) again(); else if (this.on && !this.plays) c.suspend().catch(() => {}); });
    for (const k of ['pointerup', 'touchend', 'click', 'keydown']) addEventListener(k, again, { passive: true, capture: true });   // an iPhone lets a page sound once the finger has gone up, not before
    this.master = c.createGain(); this.master.gain.value = 0.8;
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 5; comp.release.value = 0.18;
    this.master.connect(comp).connect(c.destination);
    const len = c.sampleRate * 1.8, ir = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 3.2; }
    this.reverb = c.createConvolver(); this.reverb.buffer = ir; const wet = c.createGain(); wet.gain.value = 0.28; this.reverb.connect(wet).connect(this.master);
    const n = c.sampleRate * 2, nb = (this.noiseBuf = c.createBuffer(1, n, c.sampleRate)), nd = nb.getChannelData(0); for (let i = 0; i < n; i++) nd[i] = Math.random() * 2 - 1;
  }
  async set(v) {
    this.want = v; store.set('sound', v);
    if (v) { this._boot(); await this.ctx?.resume(); this.on = !!this.ctx; } else { this.on = false; await this.ctx?.suspend(); }
    for (const f of this.subs) f(this.on);
  }
  onChange(f) { this.subs.add(f); f(this.on); }
  _out(pan = 0, wet = 0) {
    const g = this.ctx.createGain(); let end = g;
    if (pan) { const p = this.ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); g.connect(p); end = p; }
    end.connect(this.master); if (wet) { const s = this.ctx.createGain(); s.gain.value = wet; end.connect(s).connect(this.reverb); }
    return g;
  }
  /** A pitched blip: f start, to end, a attack, d decay, g loudness. */
  tone({ f = 440, to = f, type = 'sine', a = 0.004, d = 0.2, g = 0.2, pan = 0, wet = 0, when = 0, lp = 0 }) {
    if (!this.on) return; const c = this.ctx, t = Math.max(c.currentTime, when || 0);
    const o = c.createOscillator(), v = this._out(pan, wet); o.type = type;
    o.frequency.setValueAtTime(f, t); if (to !== f) o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + a + d);
    v.gain.setValueAtTime(0.0001, t); v.gain.linearRampToValueAtTime(g, t + a); v.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
    if (lp) { const q = c.createBiquadFilter(); q.type = 'lowpass'; q.frequency.setValueAtTime(lp, t); q.frequency.exponentialRampToValueAtTime(Math.max(80, lp * 0.2), t + a + d); o.connect(q).connect(v); } else o.connect(v);
    o.start(t); o.stop(t + a + d + 0.05);
  }
  /** A burst of filtered noise. */
  noise({ d = 0.2, a = 0.003, g = 0.2, type = 'bandpass', f = 1200, to = f, q = 1, pan = 0, wet = 0, when = 0 }) {
    if (!this.on) return; const c = this.ctx, t = Math.max(c.currentTime, when || 0);
    const s = c.createBufferSource(); s.buffer = this.noiseBuf; s.loop = true; s.loopStart = Math.random();
    const b = c.createBiquadFilter(); b.type = type; b.Q.value = q; b.frequency.setValueAtTime(f, t); if (to !== f) b.frequency.exponentialRampToValueAtTime(Math.max(30, to), t + a + d);
    const v = this._out(pan, wet); v.gain.setValueAtTime(0.0001, t); v.gain.linearRampToValueAtTime(g, t + a); v.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
    s.connect(b).connect(v); s.start(t, Math.random()); s.stop(t + a + d + 0.05);
  }
  /** A continuous noise bed: returns { level(v), freq(v) }. Silent while sound is off. */
  bed({ type = 'bandpass', f = 800, q = 0.8, wet = 0 } = {}) {
    let n = null;
    const make = () => { if (n || !this.ctx) return; const c = this.ctx, s = c.createBufferSource(); s.buffer = this.noiseBuf; s.loop = true; const b = c.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; const v = this._out(0, wet); v.gain.value = 0; s.connect(b).connect(v); s.start(); n = { b, v }; };
    return { level: (v) => { if (!this.on) return; make(); n?.v.gain.setTargetAtTime(v, this.ctx.currentTime, 0.05); }, freq: (v) => { if (n && this.on) n.b.frequency.setTargetAtTime(v, this.ctx.currentTime, 0.05); } };
  }
}
export const sound = new Sound();
