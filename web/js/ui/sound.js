// Efek suara yang dibuat langsung dengan Web Audio: tanpa file, tanpa library.
// AudioContext baru dibuat saat suara pertama diputar (selalu setelah ketukan pengguna,
// sesuai aturan autoplay browser).

const MASTER_VOLUME = 0.45;

let ctx = null;
let master = null;
let noiseBuffer = null;
let enabled = true;

export function setSoundOn(on) {
  enabled = Boolean(on);
  if (!enabled && ctx) ctx.suspend();
}

function audio() {
  if (!enabled) return null;
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return null;
  if (!ctx) {
    ctx = new AudioCtx();
    master = ctx.createGain();
    master.gain.value = MASTER_VOLUME;
    master.connect(ctx.destination);
  }
  if (ctx.state === "suspended") ctx.resume();
  return ctx;
}

function getNoise(ac) {
  if (!noiseBuffer) {
    noiseBuffer = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  return noiseBuffer;
}

/** Satu nada dengan selubung naik cepat lalu meluruh. */
function tone(ac, { freq, to = freq, at = 0, dur = 0.2, gain = 0.25, type = "sine" }) {
  const start = ac.currentTime + at;
  const osc = ac.createOscillator();
  const env = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  if (to !== freq) osc.frequency.exponentialRampToValueAtTime(to, start + dur);
  env.gain.setValueAtTime(0.0001, start);
  env.gain.exponentialRampToValueAtTime(gain, start + 0.01);
  env.gain.exponentialRampToValueAtTime(0.0001, start + dur);
  osc.connect(env).connect(master);
  osc.start(start);
  osc.stop(start + dur + 0.05);
}

/** Desis noise lewat filter; bisa disapu frekuensinya. */
function noise(ac, { at = 0, dur = 0.1, gain = 0.3, type = "bandpass", freq = 1500, to = freq, q = 1 }) {
  const start = ac.currentTime + at;
  const src = ac.createBufferSource();
  src.buffer = getNoise(ac);
  const filter = ac.createBiquadFilter();
  filter.type = type;
  filter.Q.value = q;
  filter.frequency.setValueAtTime(freq, start);
  if (to !== freq) filter.frequency.exponentialRampToValueAtTime(to, start + dur);
  const env = ac.createGain();
  env.gain.setValueAtTime(0.0001, start);
  env.gain.exponentialRampToValueAtTime(gain, start + 0.008);
  env.gain.exponentialRampToValueAtTime(0.0001, start + dur);
  src.connect(filter).connect(env).connect(master);
  src.start(start, Math.random() * 0.5);
  src.stop(start + dur + 0.05);
}

const play = (fn) => {
  const ac = audio();
  if (ac) fn(ac);
};

/** Anyaman tudung bergetar. Untuk Epic/Legendary ada denging naik sebagai tanda. */
export const playShake = (tease = false) => play((ac) => {
  for (let i = 0; i < 9; i++) {
    noise(ac, { at: i * 0.085 + Math.random() * 0.02, dur: 0.05, gain: 0.35, freq: 1700 + Math.random() * 900, q: 3 });
  }
  if (tease) tone(ac, { freq: 600, to: 1800, dur: 0.8, gain: 0.08, type: "triangle" });
});

/** Tudung terangkat. */
export const playLift = () => play((ac) => {
  noise(ac, { dur: 0.4, gain: 0.25, type: "lowpass", freq: 300, to: 3500, q: 0.7 });
});

/** Denting hasil, makin langka makin meriah. */
const REVEAL_NOTES = {
  common: [[784, 0]],
  rare: [[784, 0], [1047, 0.1]],
  epic: [[659, 0], [784, 0.09], [988, 0.18], [1319, 0.27]],
  legendary: [[523, 0], [659, 0.1], [784, 0.2], [1047, 0.3], [1319, 0.42], [1568, 0.54]],
};
export const playReveal = (rarity) => play((ac) => {
  const notes = REVEAL_NOTES[rarity] || REVEAL_NOTES.common;
  for (const [freq, at] of notes) tone(ac, { freq, at, dur: 0.35, gain: 0.18, type: "triangle" });
  if (rarity === "legendary") {
    for (let i = 0; i < 8; i++) tone(ac, { freq: 2000 + Math.random() * 1600, at: 0.6 + i * 0.07, dur: 0.25, gain: 0.05 });
    tone(ac, { freq: 1047, at: 0.66, dur: 1.1, gain: 0.12, type: "sine" });
  }
});

/** Nota disingkirkan (Reroll/Skip). */
export const playSwish = () => play((ac) => {
  noise(ac, { dur: 0.22, gain: 0.2, type: "highpass", freq: 1800, to: 5000, q: 0.5 });
});

/** Cap stempel di album. */
export const playStamp = () => play((ac) => {
  tone(ac, { freq: 140, to: 55, dur: 0.16, gain: 0.5, type: "sine" });
  noise(ac, { dur: 0.06, gain: 0.25, type: "lowpass", freq: 900 });
});

/** Bunyi ketuk singkat untuk tombol "Coba suara". */
export const playTest = () => play((ac) => {
  noise(ac, { dur: 0.05, gain: 0.3, freq: 2200, q: 3 });
  tone(ac, { freq: 784, at: 0.08, dur: 0.3, gain: 0.18, type: "triangle" });
  tone(ac, { freq: 1047, at: 0.18, dur: 0.35, gain: 0.16, type: "triangle" });
});
