// Every sound in VOXELFLIP is synthesised live from WebAudio oscillators: a low two-oscillator
// ambient hum with a slow drift, and short envelopes for mining, placing, gems, fruit, flipping,
// the portal, winning and losing. No audio files are loaded.

export function createAudio() {
  let ctx = null;
  let master = null;
  let humGain = null;
  let muted = false;
  let unlocked = false;

  function unlock() {
    if (!ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      ctx = new AudioCtx();
      master = ctx.createGain();
      master.gain.value = muted ? 0 : 0.5;
      master.connect(ctx.destination);
      buildHum();
    }
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    unlocked = true;
    return ctx;
  }

  function buildHum() {
    humGain = ctx.createGain();
    humGain.gain.value = 0.0001;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 320;
    filter.Q.value = 1.8;

    const low = ctx.createOscillator();
    low.type = 'sine';
    low.frequency.value = 48;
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
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 14;
    lfo.connect(lfoGain);
    lfoGain.connect(fifth.frequency);

    low.connect(filter);
    fifth.connect(filter);
    shimmer.connect(shimmerGain);
    shimmerGain.connect(filter);
    filter.connect(humGain);
    humGain.connect(master);

    low.start();
    fifth.start();
    shimmer.start();
    lfo.start();
  }

  function setHum(level) {
    if (!humGain || !ctx) return;
    const target = muted ? 0 : level;
    humGain.gain.cancelScheduledValues(ctx.currentTime);
    humGain.gain.setTargetAtTime(Math.max(0.0001, target), ctx.currentTime, 0.6);
  }

  function tone({ freq, endFreq = freq, type = 'sine', duration = 0.16, gain = 0.12, delay = 0, glideType = 'exponential' }) {
    if (!ctx || muted) return;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, freq), t0);
    if (endFreq !== freq) {
      if (glideType === 'linear') osc.frequency.linearRampToValueAtTime(Math.max(20, endFreq), t0 + duration);
      else osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t0 + duration);
    }
    env.gain.setValueAtTime(0.0001, t0);
    env.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t0 + 0.012);
    env.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    osc.connect(env);
    env.connect(master);
    osc.start(t0);
    osc.stop(t0 + duration + 0.03);
  }

  function chord(notes, step = 0.08, gain = 0.07) {
    notes.forEach((freq, i) => tone({ freq, type: 'triangle', duration: 0.5, gain, delay: i * step }));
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
      case 'gem':
        [660, 880, 1320].forEach((freq, i) => tone({ freq, type: 'sine', duration: 0.3, gain: 0.1, delay: i * 0.07 }));
        tone({ freq: 1980, type: 'sine', duration: 0.4, gain: 0.035, delay: 0.15 });
        break;
      case 'rare':
        [520, 780, 1040, 1560, 2080].forEach((freq, i) => tone({ freq, type: 'triangle', duration: 0.4, gain: 0.08, delay: i * 0.055 }));
        break;
      case 'fruit':
        tone({ freq: 420, endFreq: 880, type: 'sine', duration: 0.18, gain: 0.09 });
        tone({ freq: 880, endFreq: 1320, type: 'sine', duration: 0.16, gain: 0.06, delay: 0.1 });
        break;
      case 'flip':
        tone({ freq: 160, endFreq: 760, type: 'sawtooth', duration: 0.32, gain: 0.09 });
        tone({ freq: 240, endFreq: 1140, type: 'sine', duration: 0.34, gain: 0.08, delay: 0.02 });
        tone({ freq: 62, endFreq: 38, type: 'sine', duration: 0.4, gain: 0.13 });
        break;
      case 'deny':
        tone({ freq: 140, endFreq: 90, type: 'square', duration: 0.1, gain: 0.045 });
        break;
      case 'portal':
        tone({ freq: 110, endFreq: 880, type: 'sine', duration: 1.1, gain: 0.1 });
        chord([440, 554, 660, 880], 0.12, 0.05);
        break;
      case 'win':
        chord([523, 659, 784, 1046, 1318], 0.09, 0.09);
        tone({ freq: 1568, type: 'sine', duration: 1.2, gain: 0.06, delay: 0.5 });
        break;
      case 'lose':
        tone({ freq: 260, endFreq: 42, type: 'sawtooth', duration: 0.9, gain: 0.12 });
        tone({ freq: 180, endFreq: 32, type: 'triangle', duration: 1.1, gain: 0.08, delay: 0.08 });
        break;
      case 'click':
        tone({ freq: 620, type: 'sine', duration: 0.06, gain: 0.05 });
        break;
      default:
        break;
    }
  }

  function setMuted(value) {
    muted = value;
    if (master && ctx) master.gain.setTargetAtTime(muted ? 0 : 0.5, ctx.currentTime, 0.05);
    if (humGain && ctx && muted) humGain.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.1);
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
