/* Original drum-machine loops and a metronome. Nothing here is sampled from another app. */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.MyuzikAudio = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  const BEATS = [
    {
      id: "pocket",
      name: "Soft Pocket",
      kick: [1, 0, 0, 0, 0, 0, 0.7, 0, 1, 0, 0, 0, 0, 0, 0, 0],
      snare: [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0.4],
      hat: [0.5, 0, 0.35, 0, 0.5, 0, 0.35, 0.2, 0.5, 0, 0.35, 0, 0.5, 0, 0.45, 0.25],
    },
    {
      id: "room",
      name: "Room Lights",
      kick: [1, 0, 0, 0, 0, 0, 0.5, 0, 0, 0, 1, 0, 0, 0, 0, 0],
      snare: [0, 0, 0, 0, 1, 0, 0, 0.3, 0, 0, 0, 0, 1, 0, 0, 0],
      hat: [0.4, 0.2, 0.4, 0.2, 0.4, 0.2, 0.4, 0.2, 0.4, 0.2, 0.4, 0.2, 0.4, 0.2, 0.55, 0.2],
    },
    {
      id: "night",
      name: "Night Bus",
      kick: [1, 0, 0, 0.6, 0, 0, 1, 0, 0, 0, 0.8, 0, 0, 0, 0, 0],
      snare: [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0.3, 0],
      hat: [0.7, 0.3, 0.5, 0.3, 0.7, 0.3, 0.5, 0.3, 0.7, 0.3, 0.5, 0.3, 0.7, 0.3, 0.5, 0.3],
    },
  ];

  function peaksFor(beat) {
    const n = beat.kick.length;
    const peaks = [];
    for (let i = 0; i < n; i++) {
      peaks.push(Math.min(1, beat.kick[i] * 0.9 + beat.snare[i] * 0.7 + beat.hat[i] * 0.35));
    }
    return peaks;
  }

  function create() {
    let ctx = null;
    let timer = null;
    let nextTime = 0;
    let step = 0;
    let playing = false;
    const state = {
      bpm: 90,
      mode: "beat",
      beatId: "pocket",
      loopStart: 0,
      loopEnd: 16,
      onStep: null,
    };

    function context() {
      if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
      if (ctx.state === "suspended") ctx.resume();
      return ctx;
    }

    function beat() {
      return BEATS.find((b) => b.id === state.beatId) || BEATS[0];
    }

    function envGain(at, duration, peak) {
      const audio = context();
      const gain = audio.createGain();
      gain.connect(audio.destination);
      gain.gain.setValueAtTime(0.0001, at);
      gain.gain.exponentialRampToValueAtTime(Math.max(0.001, peak), at + 0.005);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + duration);
      return gain;
    }

    function kick(at, vel) {
      const audio = context();
      const osc = audio.createOscillator();
      const gain = envGain(at, 0.18, 0.9 * vel);
      osc.type = "sine";
      osc.frequency.setValueAtTime(160, at);
      osc.frequency.exponentialRampToValueAtTime(48, at + 0.12);
      osc.connect(gain);
      osc.start(at);
      osc.stop(at + 0.2);
    }

    function snare(at, vel) {
      const audio = context();
      const bufferSize = Math.floor(audio.sampleRate * 0.15);
      const buffer = audio.createBuffer(1, bufferSize, audio.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / bufferSize);
      const noise = audio.createBufferSource();
      noise.buffer = buffer;
      const filter = audio.createBiquadFilter();
      filter.type = "highpass";
      filter.frequency.value = 1400;
      const gain = envGain(at, 0.14, 0.35 * vel);
      noise.connect(filter);
      filter.connect(gain);
      noise.start(at);
      noise.stop(at + 0.15);
      const osc = audio.createOscillator();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(190, at);
      const tone = envGain(at, 0.08, 0.15 * vel);
      osc.connect(tone);
      osc.start(at);
      osc.stop(at + 0.09);
    }

    function hat(at, vel) {
      const audio = context();
      const bufferSize = Math.floor(audio.sampleRate * 0.05);
      const buffer = audio.createBuffer(1, bufferSize, audio.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) data[i] = Math.random() * 2 - 1;
      const noise = audio.createBufferSource();
      noise.buffer = buffer;
      const filter = audio.createBiquadFilter();
      filter.type = "highpass";
      filter.frequency.value = 7000;
      const gain = envGain(at, 0.04, 0.18 * vel);
      noise.connect(filter);
      filter.connect(gain);
      noise.start(at);
      noise.stop(at + 0.05);
    }

    function click(at, accent) {
      const audio = context();
      const osc = audio.createOscillator();
      osc.type = "square";
      osc.frequency.value = accent ? 1600 : 1100;
      const gain = envGain(at, accent ? 0.06 : 0.04, accent ? 0.18 : 0.1);
      osc.connect(gain);
      osc.start(at);
      osc.stop(at + 0.07);
    }

    function schedule(at, index) {
      if (state.mode === "metronome") {
        click(at, index % 4 === 0);
        return;
      }
      const current = beat();
      const i = index % current.kick.length;
      if (current.kick[i]) kick(at, current.kick[i]);
      if (current.snare[i]) snare(at, current.snare[i]);
      if (current.hat[i]) hat(at, current.hat[i]);
    }

    function tick() {
      const audio = context();
      const stepLen = (60 / state.bpm) / 4;
      while (nextTime < audio.currentTime + 0.12) {
        if (step < state.loopStart || step >= state.loopEnd) step = state.loopStart;
        schedule(nextTime, step);
        if (state.onStep) state.onStep(step, state.loopEnd - state.loopStart);
        nextTime += stepLen;
        step += 1;
        if (step >= state.loopEnd) step = state.loopStart;
      }
    }

    function play() {
      const audio = context();
      if (playing) return;
      playing = true;
      nextTime = audio.currentTime + 0.05;
      step = state.loopStart;
      tick();
      timer = setInterval(tick, 25);
    }

    function pause() {
      playing = false;
      if (timer) clearInterval(timer);
      timer = null;
    }

    function toggle() {
      if (playing) pause();
      else play();
      return playing;
    }

    return {
      BEATS,
      state,
      peaksFor,
      play,
      pause,
      toggle,
      isPlaying: () => playing,
      setBpm(n) { state.bpm = Math.max(40, Math.min(200, Math.round(n))); },
      setBeat(id) { state.beatId = id; },
      setMode(mode) { state.mode = mode === "metronome" ? "metronome" : "beat"; },
      setLoop(start, end) {
        const len = 16;
        state.loopStart = Math.max(0, Math.min(len - 1, start));
        state.loopEnd = Math.max(state.loopStart + 1, Math.min(len, end));
      },
    };
  }

  return { BEATS, peaksFor, create };
});
