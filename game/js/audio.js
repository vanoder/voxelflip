// All of VOXELFLIP's audio is synthesised at runtime from WebAudio oscillators plus one cached
// noise buffer. No file is loaded. There is a quiet drone under everything (two low oscillators and
// a slow LFO), and short envelopes for mining, building, gems, fruit, jumping, landings, the flip,
// the portal, winning and losing.
//
// The flip is deliberately a body sound: filtered noise sweeping downward plus a sub thump. The
// portal answers with a bright two-note bell, so "the way home is open" never sounds like "I turned
// upside down".
export function createAudio() {
  let ctx = null;
  let master = null;
  let hum = null;
  let noise = null;
  let muted = false;
  let unlocked = false;

  function unlock() {
    if (!ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      ctx = new AudioCtx();

      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.value = -20;
      compressor.knee.value = 18;
      compressor.ratio.value = 5;
      compressor.attack.value = 0.004;
      compressor.release.value = 0.22;

      master = ctx.createGain();
      master.gain.value = muted ? 0 : 0.5;
      master.connect(compressor);
      compressor.connect(ctx.destination);

      buildNoise();
      buildHum();
    }
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    unlocked = true;
    return ctx;
  }

  /** Brown-ish noise: integrated white noise with a leak, which reads as air rather than static. */
  function buildNoise() {
    const frames = Math.floor(ctx.sampleRate * 1.2);
    noise = ctx.createBuffer(1, frames, ctx.sampleRate);
    const data = noise.getChannelData(0);
    let last = 0;
    for (let i = 0; i < frames; i += 1) {
      last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02;
      data[i] = last * 3.2;
    }
  }

  /** The drone: a root, a detuned fifth, a faint shimmer, and an LFO that widens the fifth. */
  function buildHum() {
    hum = ctx.createGain();
    hum.gain.value = 0.0001;

    const lowpass = ctx.createBiquadFilter();
    lowpass.type = 'lowpass';
    lowpass.frequency.value = 320;
    lowpass.Q.value = 1.8;

    const root = ctx.createOscillator();
    root.type = 'sine';
    root.frequency.value = 48;

    const fifth = ctx.createOscillator();
    fifth.type = 'triangle';
    fifth.frequency.value = 72.5;
    fifth.detune.value = 6;

    const shimmer = ctx.createOscillator();
    shimmer.type = 'sine';
    shimmer.frequency.value = 194;
    const shimmerGain = ctx.createGain();
    shimmerGain.gain.value = 0.035;

    const lfo = ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.value = 0.075;
    const lfoDepth = ctx.createGain();
    lfoDepth.gain.value = 14;
    lfo.connect(lfoDepth);
    lfoDepth.connect(fifth.frequency);

    root.connect(lowpass);
    fifth.connect(lowpass);
    shimmer.connect(shimmerGain);
    shimmerGain.connect(lowpass);
    lowpass.connect(hum);
    hum.connect(master);

    root.start();
    fifth.start();
    shimmer.start();
    lfo.start();
  }

  function setHum(level) {
    if (!hum || !ctx) return;
    hum.gain.cancelScheduledValues(ctx.currentTime);
    hum.gain.setTargetAtTime(Math.max(0.0001, muted ? 0 : level), ctx.currentTime, 0.6);
  }

  /** One oscillator with an exponential envelope and an optional pitch glide. */
  function tone({
    freq,
    endFreq = freq,
    type = 'sine',
    duration = 0.16,
    gain = 0.12,
    delay = 0,
    attack = 0.012,
    linear = false,
  }) {
    if (!ctx || muted) return;
    const start = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, freq), start);
    if (endFreq !== freq) {
      const to = Math.max(20, endFreq);
      if (linear) osc.frequency.linearRampToValueAtTime(to, start + duration);
      else osc.frequency.exponentialRampToValueAtTime(to, start + duration);
    }
    env.gain.setValueAtTime(0.0001, start);
    env.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), start + attack);
    env.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    osc.connect(env);
    env.connect(master);
    osc.start(start);
    osc.stop(start + duration + 0.03);
  }

  /** A struck bell: fundamental plus two quiet partials. */
  function bell(freq, delay, gain = 0.1, duration = 1.5) {
    tone({ freq, type: 'sine', duration, gain, delay });
    tone({ freq: freq * 2.01, type: 'sine', duration: duration * 0.62, gain: gain * 0.34, delay });
    tone({ freq: freq * 3.98, type: 'sine', duration: duration * 0.34, gain: gain * 0.14, delay });
  }

  /** Noise through a closing lowpass, with a soft sub under it. */
  function whoosh({ duration = 0.55, gain = 0.3, from = 1500, to = 120 } = {}) {
    if (!ctx || muted || !noise) return;
    const start = ctx.currentTime;
    const source = ctx.createBufferSource();
    source.buffer = noise;
    source.playbackRate.value = 0.8;

    const lowpass = ctx.createBiquadFilter();
    lowpass.type = 'lowpass';
    lowpass.Q.value = 1.2;
    lowpass.frequency.setValueAtTime(from, start);
    lowpass.frequency.exponentialRampToValueAtTime(Math.max(60, to), start + duration);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, start);
    env.gain.exponentialRampToValueAtTime(gain, start + duration * 0.22);
    env.gain.exponentialRampToValueAtTime(0.0001, start + duration);

    source.connect(lowpass);
    lowpass.connect(env);
    env.connect(master);
    source.start(start);
    source.stop(start + duration + 0.05);
    tone({ freq: 92, endFreq: 44, type: 'sine', duration: duration * 0.8, gain: gain * 0.42 });
  }

  function arpeggio(notes, step, gain, type = 'triangle', duration = 0.45) {
    notes.forEach((freq, i) => tone({ freq, type, duration, gain, delay: i * step }));
  }

  function play(name) {
    if (!ctx || muted) return;
    switch (name) {
      case 'break':
        tone({ freq: 150, endFreq: 62, type: 'sawtooth', duration: 0.14, gain: 0.11 });
        tone({ freq: 210, endFreq: 95, type: 'square', duration: 0.08, gain: 0.04 });
        break;
      case 'place':
        tone({ freq: 330, endFreq: 180, type: 'square', duration: 0.07, gain: 0.06 });
        break;
      case 'step':
        tone({ freq: 90, endFreq: 55, type: 'triangle', duration: 0.05, gain: 0.025 });
        break;
      case 'jump':
        tone({ freq: 220, endFreq: 380, type: 'triangle', duration: 0.09, gain: 0.035 });
        break;
      case 'land':
        tone({ freq: 110, endFreq: 58, type: 'triangle', duration: 0.1, gain: 0.05 });
        whoosh({ duration: 0.14, gain: 0.05, from: 600, to: 180 });
        break;
      case 'gem':
        arpeggio([660, 880, 1320], 0.07, 0.1, 'sine', 0.3);
        tone({ freq: 1980, type: 'sine', duration: 0.4, gain: 0.035, delay: 0.15 });
        break;
      case 'rare':
        arpeggio([520, 780, 1040, 1560, 2080], 0.055, 0.08, 'triangle', 0.4);
        break;
      case 'fruit':
        tone({ freq: 420, endFreq: 880, type: 'sine', duration: 0.18, gain: 0.09 });
        tone({ freq: 880, endFreq: 1320, type: 'sine', duration: 0.16, gain: 0.06, delay: 0.1 });
        break;
      case 'flip':
        whoosh({ duration: 0.62, gain: 0.34, from: 1900, to: 90 });
        tone({ freq: 160, endFreq: 760, type: 'sawtooth', duration: 0.3, gain: 0.055 });
        tone({ freq: 58, endFreq: 34, type: 'sine', duration: 0.5, gain: 0.14 });
        break;
      case 'deny':
        tone({ freq: 140, endFreq: 90, type: 'square', duration: 0.1, gain: 0.045 });
        break;
      case 'portal':
        // F5 then C6, with soft octaves underneath: clean, bright, and the longest tail in the game.
        bell(698.46, 0, 0.12, 1.7);
        bell(1046.5, 0.26, 0.1, 2.1);
        tone({ freq: 349.23, type: 'triangle', duration: 1.5, gain: 0.05, delay: 0.02 });
        tone({ freq: 523.25, type: 'triangle', duration: 1.8, gain: 0.04, delay: 0.28 });
        tone({ freq: 110, endFreq: 440, type: 'sine', duration: 1.3, gain: 0.06 });
        arpeggio([440, 554, 660, 880], 0.12, 0.04, 'sine', 0.5);
        break;
      case 'quest':
        // The fanfare: a rising major run, a bell on the top note, and a low root to land it.
        arpeggio([523.25, 659.25, 783.99, 1046.5], 0.075, 0.075, 'triangle', 0.42);
        bell(1318.5, 0.32, 0.06, 1.1);
        tone({ freq: 130.81, type: 'sine', duration: 0.7, gain: 0.06, delay: 0.04 });
        break;
      case 'win':
        arpeggio([523, 659, 784, 1046, 1318], 0.09, 0.09, 'triangle', 0.5);
        tone({ freq: 1568, type: 'sine', duration: 1.2, gain: 0.06, delay: 0.5 });
        break;
      case 'lose':
        tone({ freq: 260, endFreq: 42, type: 'sawtooth', duration: 0.9, gain: 0.12 });
        tone({ freq: 180, endFreq: 32, type: 'triangle', duration: 1.1, gain: 0.08, delay: 0.08 });
        break;
      case 'click':
        tone({ freq: 620, type: 'sine', duration: 0.06, gain: 0.05 });
        break;
      case 'toast':
        // A two-note card being dealt: bright, quiet, over before it can annoy.
        tone({ freq: 880, type: 'triangle', duration: 0.1, gain: 0.05 });
        tone({ freq: 1318.5, type: 'sine', duration: 0.22, gain: 0.045, delay: 0.09 });
        break;
      case 'craft':
        // Anvil: a short metal tick, then the ring under it.
        tone({ freq: 240, endFreq: 120, type: 'square', duration: 0.09, gain: 0.07 });
        bell(1046.5, 0.03, 0.055, 0.7);
        whoosh({ duration: 0.22, gain: 0.08, from: 900, to: 240 });
        break;
      case 'bite':
        whoosh({ duration: 0.2, gain: 0.12, from: 2200, to: 500 });
        tone({ freq: 420, endFreq: 160, type: 'sawtooth', duration: 0.16, gain: 0.07 });
        break;
      case 'crab':
        tone({ freq: 96, endFreq: 58, type: 'sawtooth', duration: 0.28, gain: 0.06 });
        tone({ freq: 160, endFreq: 120, type: 'square', duration: 0.12, gain: 0.03, delay: 0.05 });
        break;
      case 'thunder':
        whoosh({ duration: 1.6, gain: 0.2, from: 420, to: 40 });
        tone({ freq: 52, endFreq: 28, type: 'sine', duration: 1.5, gain: 0.09, delay: 0.12 });
        break;
      case 'weather':
        whoosh({ duration: 1.1, gain: 0.1, from: 900, to: 220 });
        tone({ freq: 392, type: 'sine', duration: 0.6, gain: 0.03, delay: 0.2 });
        break;
      default:
        break;
    }
  }

  function setMuted(value) {
    muted = value;
    if (master && ctx) master.gain.setTargetAtTime(muted ? 0 : 0.5, ctx.currentTime, 0.05);
    if (hum && ctx && muted) hum.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.1);
  }

  return {
    unlock,
    play,
    setHum,
    setMuted,
    isMuted: () => muted,
    isUnlocked: () => unlocked,
  };
}
