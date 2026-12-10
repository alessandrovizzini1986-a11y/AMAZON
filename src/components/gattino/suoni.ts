/**
 * Miagolio e fusa del gattino, fatti al momento con la Web Audio API (nessun file audio da scaricare). Partono solo se
 * l'audio è acceso nella scheda del gattino (spento all'inizio) e dopo un gesto della persona, come chiede il browser.
 *
 * Il miao è una piccola voce: una sorgente con la "gola" (onda a impulsi con un filo di respiro) che passa per tre
 * filtri come le cavità della bocca (formanti), che scorrono dalla "m" chiusa alla "i", alla "a" aperta e alla "o"
 * finale; la nota sale e poi scende, con un leggero vibrato. Le fusa sono un fruscio basso che pulsa come il
 * respiro (non un ronzio elettrico).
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

/** Un miao: «m-i-a-o», tenero e breve. Un po' diverso ogni volta. */
export async function miagola() {
  const c = await contesto();
  if (!c) return;
  const t = c.currentTime + 0.02, dur = 0.72 + Math.random() * 0.18, k = 0.92 + Math.random() * 0.16;
  const out = c.createGain();
  out.gain.value = 0.9;
  const comp = c.createDynamicsCompressor();
  out.connect(comp).connect(c.destination);

  // la gola: onda a impulsi stretti (più ricca della dente di sega, meno "elettronica")
  const reale = new Float32Array(40), imm = new Float32Array(40);
  for (let i = 1; i < 40; i++) reale[i] = Math.sin((i * Math.PI) / 3) / i;
  const gola = c.createOscillator();
  gola.setPeriodicWave(c.createPeriodicWave(reale, imm));
  const f0 = gola.frequency;
  f0.setValueAtTime(430 * k, t);
  f0.linearRampToValueAtTime(560 * k, t + dur * 0.18);
  f0.linearRampToValueAtTime(760 * k, t + dur * 0.42);
  f0.linearRampToValueAtTime(620 * k, t + dur * 0.7);
  f0.exponentialRampToValueAtTime(380 * k, t + dur);
  const vib = c.createOscillator(), vibG = c.createGain();
  vib.frequency.value = 6.2; vibG.gain.value = 9 * k;
  vib.connect(vibG).connect(f0);

  // il respiro: un filo di rumore nella voce
  const fiato = rumore(c, dur + 0.1), fiatoF = c.createBiquadFilter(), fiatoG = c.createGain();
  fiatoF.type = "highpass"; fiatoF.frequency.value = 2500; fiatoG.gain.value = 0.035;
  fiato.connect(fiatoF).connect(fiatoG);

  // inviluppo: la "m" parte morbida e chiusa, cresce sulla "a", si spegne sulla "o"
  const voce = c.createGain();
  voce.gain.setValueAtTime(0.0001, t);
  voce.gain.exponentialRampToValueAtTime(0.05, t + 0.05);
  voce.gain.exponentialRampToValueAtTime(0.16, t + dur * 0.4);
  voce.gain.exponentialRampToValueAtTime(0.1, t + dur * 0.75);
  voce.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  gola.connect(voce); fiatoG.connect(voce);

  // la bocca: tre formanti che scorrono m → i → a → o
  const F: [number, number, number, number, number][] = [
    // [m, i, a, o, guadagno]
    [300, 350, 950, 520, 1],
    [1100, 2300, 1550, 900, 0.7],
    [2600, 3100, 2700, 2500, 0.3],
  ];
  for (const [m, i, a, o, gn] of F) {
    const bp = c.createBiquadFilter(), g = c.createGain();
    bp.type = "bandpass"; bp.Q.value = 7;
    bp.frequency.setValueAtTime(m * k, t);
    bp.frequency.linearRampToValueAtTime(i * k, t + dur * 0.2);
    bp.frequency.linearRampToValueAtTime(a * k, t + dur * 0.5);
    bp.frequency.linearRampToValueAtTime(o * k, t + dur);
    g.gain.value = gn * 3.2;
    voce.connect(bp).connect(g).connect(out);
  }
  // la "m" iniziale passa dal naso: un po' di suono basso diretto, solo all'inizio
  const naso = c.createBiquadFilter(), nasoG = c.createGain();
  naso.type = "lowpass"; naso.frequency.value = 500;
  nasoG.gain.setValueAtTime(0.9, t); nasoG.gain.linearRampToValueAtTime(0, t + dur * 0.25);
  voce.connect(naso).connect(nasoG).connect(out);

  gola.start(t); vib.start(t); fiato.start(t);
  gola.stop(t + dur + 0.05); vib.stop(t + dur + 0.05); fiato.stop(t + dur + 0.05);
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
