// All audio is synthesised with WebAudio, so there are no copyrighted assets to ship.
let ctx, master, musicGain, musicTimer, step = 0;
const saved = (() => { try { return JSON.parse(localStorage.getItem('lis-audio')); } catch { return null; } })();
export const settings = { sfx: true, music: true, vol: 0.7, ...saved };
const save = () => { try { localStorage.setItem('lis-audio', JSON.stringify(settings)); } catch { /* ignore */ } };

function ac() {
  if (!ctx) {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain(); master.connect(ctx.destination);
    musicGain = ctx.createGain(); musicGain.connect(master);
  }
  master.gain.value = settings.vol;
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}
function tone(freq, dur, { type = 'sine', vol = 0.25, when = 0, slide = 0, dest } = {}) {
  const c = ac(), o = c.createOscillator(), g = c.createGain(), t = c.currentTime + when;
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq * slide), t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(dest || master); o.start(t); o.stop(t + dur + 0.05);
}
const on = (fn) => (...a) => { if (settings.sfx) try { fn(...a); } catch { /* audio blocked */ } };

export const click = on(() => tone(660, 0.07, { type: 'triangle', vol: 0.18 }));
export const roll = on(() => { for (let i = 0; i < 9; i++) tone(180 + Math.random() * 260, 0.05, { type: 'square', vol: 0.07, when: i * 0.075 }); });
export const stepSfx = on(() => tone(520, 0.07, { type: 'triangle', vol: 0.2, slide: 1.3 }));
export const capture = on(() => { tone(420, 0.35, { type: 'sawtooth', vol: 0.22, slide: 0.25 }); tone(90, 0.3, { type: 'sine', vol: 0.3 }); });
export const home = on(() => [523, 659, 784].forEach((f, i) => tone(f, 0.25, { type: 'triangle', vol: 0.22, when: i * 0.09 })));
export const win = on(() => [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => tone(f, 0.32, { type: 'triangle', vol: 0.25, when: i * 0.13 })));
export const turn = on(() => tone(880, 0.12, { type: 'sine', vol: 0.16 }));
export const fail = on(() => tone(200, 0.25, { type: 'sawtooth', vol: 0.12, slide: 0.6 }));

const SCALE = [0, 2, 4, 7, 9, 12, 9, 7]; // major pentatonic arpeggio
function musicTick() {
  if (!settings.music) return;
  const base = 196 * Math.pow(2, [0, 0, 5, 7][Math.floor(step / 8) % 4] / 12);
  for (let i = 0; i < 8; i++) tone(base * Math.pow(2, SCALE[i] / 12), 0.28, { type: 'triangle', vol: 0.05, when: i * 0.25, dest: musicGain });
  step += 8;
}
export function startMusic() {
  if (musicTimer || !settings.music) return;
  try { ac(); musicGain.gain.value = 1; musicTick(); musicTimer = setInterval(musicTick, 2000); } catch { /* ignore */ }
}
export function stopMusic() { clearInterval(musicTimer); musicTimer = null; }
export function configure(patch) {
  Object.assign(settings, patch); save();
  if (master) master.gain.value = settings.vol;
  if (patch.music === false) stopMusic();
  if (patch.music === true) startMusic();
}
// Browsers only allow audio after a gesture.
if (typeof window !== 'undefined') window.addEventListener('pointerdown', () => startMusic(), { once: true });
