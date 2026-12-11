/**
 * Le fusa del gattino, fatti al momento con la Web Audio API (nessun file audio da scaricare). Partono solo se
 * l'audio è acceso nella scheda del gattino (spento all'inizio) e dopo un gesto della persona, come chiede il browser.
 *
 * Solo le fusa (titolare 11/12/2026: il miao «fa schifo», le fusa «sono perfette»): un fruscio basso che pulsa come
 * il respiro (non un ronzio elettrico).
 */
let ctx: AudioContext | null = null;
const contesto = async () => {
  if (typeof window === "undefined" || !("AudioContext" in window)) return null;
  ctx ??= new AudioContext();
  if (ctx.state === "suspended") await ctx.resume().catch(() => null);
  return ctx;
};

/** Rumore bianco da un buffer, per il respiro e le fusa. */
function rumore(c: AudioContext, secondi: number) {
  const b = c.createBuffer(1, Math.ceil(c.sampleRate * secondi), c.sampleRate);
  const d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const s = c.createBufferSource();
  s.buffer = b;
  return s;
}

/** Le fusa: un fruscio basso che pulsa ~25 volte al secondo, su due respiri (dentro e fuori). */
export async function fusa() {
  const c = await contesto();
  if (!c) return;
  const t = c.currentTime + 0.02, dur = 2.2;
  const src = rumore(c, dur + 0.1);
  const lp = c.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 420; lp.Q.value = 0.7;
  const hp = c.createBiquadFilter(); hp.type = "highpass"; hp.frequency.value = 60;
  // la pulsazione delle fusa
  const am = c.createGain(); am.gain.value = 0.5;
  const lfo = c.createOscillator(), lfoG = c.createGain();
  lfo.frequency.value = 24; lfoG.gain.value = 0.5;
  lfo.connect(lfoG).connect(am.gain);
  // i due respiri: dentro (più piano) e fuori
  const resp = c.createGain();
  resp.gain.setValueAtTime(0.0001, t);
  for (const [a, b, v] of [[0, 0.95, 0.5], [1.05, 2.15, 0.7]] as const) {
    resp.gain.exponentialRampToValueAtTime(v, t + a + 0.25);
    resp.gain.exponentialRampToValueAtTime(0.0001, t + b);
  }
  const out = c.createGain(); out.gain.value = 0.5;
  src.connect(hp).connect(lp).connect(am).connect(resp).connect(out).connect(c.destination);
  src.start(t); lfo.start(t); src.stop(t + dur); lfo.stop(t + dur);
}
