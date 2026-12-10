/**
 * Miagolio e fusa del gattino, fatti al momento con la Web Audio API (nessun file audio da scaricare). Partono solo se
 * l'audio è acceso nella scheda del gattino (spento all'inizio) e dopo un gesto della persona, come chiede il browser.
 */
let ctx: AudioContext | null = null;
const contesto = async () => {
  if (typeof window === "undefined" || !("AudioContext" in window)) return null;
  ctx ??= new AudioContext();
  if (ctx.state === "suspended") await ctx.resume().catch(() => null);
  return ctx;
};

/** Un miao tenue: una nota che sale e scende, filtrata come una voce. */
export async function miagola() {
  const c = await contesto();
  if (!c) return;
  const t = c.currentTime, o = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain();
  o.type = "sawtooth";
  o.frequency.setValueAtTime(520, t);
  o.frequency.linearRampToValueAtTime(860, t + 0.18);
  o.frequency.linearRampToValueAtTime(470, t + 0.6);
  f.type = "bandpass"; f.frequency.value = 1300; f.Q.value = 2.2;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.07, t + 0.06);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.65);
  o.connect(f).connect(g).connect(c.destination);
  o.start(t); o.stop(t + 0.7);
}

/** Le fusa: un brontolio basso che va e viene (due respiri). */
export async function fusa() {
  const c = await contesto();
  if (!c) return;
  const t = c.currentTime, o = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain();
  o.type = "sawtooth"; o.frequency.value = 27;
  f.type = "lowpass"; f.frequency.value = 380;
  g.gain.setValueAtTime(0.0001, t);
  for (const [a, b] of [[0, 0.62], [0.78, 1.4]]) {
    g.gain.exponentialRampToValueAtTime(0.14, t + a + 0.12);
    g.gain.exponentialRampToValueAtTime(0.0001, t + b);
  }
  o.connect(f).connect(g).connect(c.destination);
  o.start(t); o.stop(t + 1.5);
}
