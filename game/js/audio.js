// WebAudio synth: every sound is generated (no files). Digs thump, placements clack, the flip
// whooshes upward, gems chime, a quest plays a fanfare, the win rises and the loss falls.
export function createAudio() {
  let ctx = null;
  let master = null;
  let muted = false;

  function ensure() {
    if (ctx) return ctx;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.22;
    master.connect(ctx.destination);
    return ctx;
  }

  function resume() {
    const c = ensure();
    if (c && c.state === 'suspended') c.resume();
  }

  function tone({ freq = 220, type = 'square', dur = 0.12, gain = 0.5, slide = 0, delay = 0, detune = 0 }) {
    const c = ensure();
    if (!c || muted) return;
    if (c.state !== 'running') { c.resume(); return; }
    const t0 = c.currentTime + delay;
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t0 + dur);
    if (detune) osc.detune.value = detune;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g); g.connect(master);
    osc.start(t0); osc.stop(t0 + dur + 0.02);
  }

  function noise({ dur = 0.14, gain = 0.3, hp = 400, lp = 5000, delay = 0 }) {
    const c = ensure();
    if (!c || muted) return;
    if (c.state !== 'running') { c.resume(); return; }
    const t0 = c.currentTime + delay;
    const frames = Math.max(1, Math.floor(c.sampleRate * dur));
    const buffer = c.createBuffer(1, frames, c.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < frames; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / frames);
    const src = c.createBufferSource();
    src.buffer = buffer;
    const biquad = c.createBiquadFilter();
    biquad.type = 'bandpass';
    biquad.frequency.value = (hp + lp) / 2;
    biquad.Q.value = 0.9;
    const g = c.createGain();
    g.gain.value = gain;
    src.connect(biquad); biquad.connect(g); g.connect(master);
    src.start(t0);
  }

  const sfx = {
    dig() { noise({ dur: 0.1, gain: 0.35, hp: 200, lp: 1400 }); tone({ freq: 150, type: 'triangle', dur: 0.08, gain: 0.2, slide: -60 }); },
    place() { tone({ freq: 220, type: 'square', dur: 0.07, gain: 0.18, slide: 90 }); noise({ dur: 0.05, gain: 0.12, hp: 900, lp: 3000 }); },
    gem() { [880, 1320, 1760].forEach((f, i) => tone({ freq: f, type: 'sine', dur: 0.22, gain: 0.3, delay: i * 0.06 })); },
    flip() { tone({ freq: 140, type: 'sawtooth', dur: 0.32, gain: 0.22, slide: 420 }); noise({ dur: 0.3, gain: 0.16, hp: 300, lp: 2600 }); },
    hurt() { tone({ freq: 240, type: 'sawtooth', dur: 0.18, gain: 0.25, slide: -120 }); },
    land() { noise({ dur: 0.08, gain: 0.14, hp: 120, lp: 700 }); },
    step() { noise({ dur: 0.03, gain: 0.05, hp: 300, lp: 900 }); },
    craft() { tone({ freq: 420, type: 'triangle', dur: 0.1, gain: 0.2 }); tone({ freq: 660, type: 'triangle', dur: 0.12, gain: 0.2, delay: 0.09 }); },
    quest() { [523, 659, 784, 1047].forEach((f, i) => tone({ freq: f, type: 'square', dur: 0.16, gain: 0.2, delay: i * 0.09 })); },
    win() { [523, 659, 784, 1047, 1319].forEach((f, i) => tone({ freq: f, type: 'triangle', dur: 0.4, gain: 0.3, delay: i * 0.13 })); },
    lose() { [440, 370, 294, 196].forEach((f, i) => tone({ freq: f, type: 'sawtooth', dur: 0.34, gain: 0.24, delay: i * 0.14 })); },
    portal() { [196, 262, 330, 392].forEach((f, i) => tone({ freq: f, type: 'sine', dur: 0.6, gain: 0.18, delay: i * 0.1 })); },
  };

  return {
    resume,
    get muted() { return muted; },
    toggleMute() { muted = !muted; return muted; },
    play(name) { if (sfx[name]) sfx[name](); },
    tone, noise,
  };
}
