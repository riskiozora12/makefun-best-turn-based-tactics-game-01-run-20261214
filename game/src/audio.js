// Emberfall Tactics — procedural WebAudio sound. No audio files, no network:
// every cue is a few oscillators / filtered noise bursts synthesised on the fly.

let ctx = null;
let muted = false;
let ambienceNodes = null;

export function audioReady() { return ctx !== null; }
export function isMuted() { return muted; }
export function toggleMute() {
  muted = !muted;
  if (ctx && ambienceNodes) ambienceNodes.gain.gain.value = muted ? 0 : 0.035;
  return muted;
}

// Must be called from a user gesture at least once (browser autoplay rules).
export function unlockAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  startAmbience();
}

function tone(freq, dur, type = 'sine', vol = 0.16, slideTo = null, delay = 0) {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
  gain.gain.setValueAtTime(0, t0);
  gain.gain.linearRampToValueAtTime(vol, t0 + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(gain).connect(ctx.destination);
  osc.start(t0); osc.stop(t0 + dur + 0.05);
}

function noise(dur, vol = 0.12, filterFreq = 1200, delay = 0, type = 'bandpass') {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime + delay;
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource(); src.buffer = buffer;
  const filter = ctx.createBiquadFilter(); filter.type = type; filter.frequency.value = filterFreq;
  const gain = ctx.createGain(); gain.gain.value = vol;
  src.connect(filter).connect(gain).connect(ctx.destination);
  src.start(t0);
}

// A soft wind / ember-crackle bed: looped filtered noise at very low volume.
function startAmbience() {
  if (!ctx || ambienceNodes) return;
  const len = ctx.sampleRate * 3;
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let last = 0;
  for (let i = 0; i < len; i++) { // brownish noise, gentle
    const white = Math.random() * 2 - 1;
    last = (last + 0.02 * white) / 1.02;
    data[i] = last * 3.2;
  }
  const src = ctx.createBufferSource(); src.buffer = buffer; src.loop = true;
  const filter = ctx.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = 420;
  const gain = ctx.createGain(); gain.gain.value = muted ? 0 : 0.035;
  const lfo = ctx.createOscillator(); lfo.frequency.value = 0.07;
  const lfoGain = ctx.createGain(); lfoGain.gain.value = 130;
  lfo.connect(lfoGain).connect(filter.frequency);
  src.connect(filter).connect(gain).connect(ctx.destination);
  src.start(); lfo.start();
  ambienceNodes = { gain };
}

export const sfx = {
  select()  { tone(660, 0.07, 'triangle', 0.10); tone(990, 0.09, 'triangle', 0.07, null, 0.045); },
  step()    { noise(0.06, 0.05, 500); },
  confirm() { tone(523, 0.10, 'triangle', 0.12); tone(784, 0.14, 'triangle', 0.12, null, 0.07); },
  cancel()  { tone(392, 0.10, 'triangle', 0.09, 311); },
  swing()   { noise(0.14, 0.10, 2400); },
  bow()     { tone(880, 0.16, 'sawtooth', 0.05, 220); noise(0.10, 0.06, 3000); },
  spell()   { tone(440, 0.30, 'sine', 0.12, 1320); tone(660, 0.30, 'triangle', 0.08, 1760, 0.05); },
  hit()     { noise(0.12, 0.16, 900); tone(140, 0.16, 'square', 0.10, 70); },
  crit()    { noise(0.18, 0.20, 1600); tone(1180, 0.22, 'square', 0.08, 590); tone(90, 0.30, 'sine', 0.22, 45); },
  miss()    { noise(0.16, 0.07, 3400); tone(1200, 0.14, 'sine', 0.05, 700); },
  hurt()    { tone(220, 0.18, 'sawtooth', 0.09, 130); },
  heal()    { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.28, 'sine', 0.09, null, i * 0.09)); },
  shield()  { tone(330, 0.25, 'triangle', 0.12, 495); noise(0.2, 0.05, 700); },
  death()   { tone(196, 0.55, 'sawtooth', 0.10, 49); noise(0.4, 0.10, 400, 0, 'lowpass'); },
  turn()    { tone(392, 0.14, 'triangle', 0.11); tone(587, 0.20, 'triangle', 0.11, null, 0.10); },
  enemyTurn() { tone(262, 0.18, 'triangle', 0.11); tone(196, 0.26, 'triangle', 0.11, null, 0.12); },
  victory() { [392, 523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, 0.55, 'triangle', 0.13, null, i * 0.13)); },
  defeat()  { [392, 370, 349, 262].forEach((f, i) => tone(f, 0.6, 'triangle', 0.12, null, i * 0.22)); },
};
