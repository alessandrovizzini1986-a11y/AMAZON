/**
 * Musica ed effetti del mini gioco, generati con Web Audio (oscillatori e rumore): nessun file audio da scaricare.
 * La musica è il ritornello di "Jingle Bells" (J. L. Pierpont, 1857, di pubblico dominio) in stile chiptune:
 * melodia a onda quadra, basso "oom-pah" a onda triangolare, charleston di rumore; accelera a ogni livello.
 * Le note si programmano poco in anticipo dentro il ciclo di disegno del gioco (niente timer in più).
 */
const NOTE: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
export const freq = (n: string) => { const m = /^([A-G])(#?)(\d)$/.exec(n)!; const midi = (Number(m[3]) + 1) * 12 + NOTE[m[1]] + (m[2] ? 1 : 0); return 440 * 2 ** ((midi - 69) / 12); };

/** [nota, battiti]: ritornello di Jingle Bells, 64 battiti (16 battute) */
export const MELODIA: [string, number][] = [
  ["E5", 1], ["E5", 1], ["E5", 2], ["E5", 1], ["E5", 1], ["E5", 2], ["E5", 1], ["G5", 1], ["C5", 1.5], ["D5", 0.5], ["E5", 4],
  ["F5", 1], ["F5", 1], ["F5", 1.5], ["F5", 0.5], ["F5", 1], ["E5", 1], ["E5", 1], ["E5", 0.5], ["E5", 0.5], ["E5", 1], ["D5", 1], ["D5", 1], ["E5", 1], ["D5", 2], ["G5", 2],
  ["E5", 1], ["E5", 1], ["E5", 2], ["E5", 1], ["E5", 1], ["E5", 2], ["E5", 1], ["G5", 1], ["C5", 1.5], ["D5", 0.5], ["E5", 4],
  ["F5", 1], ["F5", 1], ["F5", 1.5], ["F5", 0.5], ["F5", 1], ["E5", 1], ["E5", 1], ["E5", 0.5], ["E5", 0.5], ["G5", 1], ["G5", 1], ["F5", 1], ["D5", 1], ["C5", 4],
];
/** accordo di ogni battuta: [fondamentale, quinta] */
const BASSO: [string, string][] = ["C", "C", "C", "C", "F", "C", "G", "G", "C", "C", "C", "C", "F", "C", "G", "C"].map((a) => (a === "C" ? ["C3", "G3"] : a === "F" ? ["F3", "C4"] : ["G3", "D4"]));

export type Effetto = "salto" | "pacco" | "prime" | "consegna" | "perfetta" | "colpo" | "multa" | "unoUp" | "caffe" | "clear" | "gameover" | "bip" | "via" | "menu" | "scegli" | "vuoto";

export function creaAudio() {
  let ctx: AudioContext | null = null, master: GainNode, musicaG: GainNode, effettiG: GainNode, rumore: AudioBuffer;
  let musicaAccesa = false, volMusica = 0.5, volEffetti = 0.7, effettiAccesi = true, abbassata = false;
  let iNota = 0, tNota = 0, battito = 0, tBattito = 0, bpm = 140;

  function prepara() {
    if (ctx) { if (ctx.state === "suspended") void ctx.resume(); return true; }
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    master = ctx.createGain(); master.connect(ctx.destination);
    musicaG = ctx.createGain(); musicaG.connect(master);
    effettiG = ctx.createGain(); effettiG.connect(master);
    rumore = ctx.createBuffer(1, ctx.sampleRate * 0.5, ctx.sampleRate);
    const d = rumore.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    volumi();
    return true;
  }
  function volumi() {
    if (!ctx) return;
    musicaG.gain.setTargetAtTime(musicaAccesa ? volMusica * 0.6 * (abbassata ? 0.3 : 1) : 0, ctx.currentTime, 0.05);
    effettiG.gain.setTargetAtTime(effettiAccesi ? volEffetti : 0, ctx.currentTime, 0.02);
  }
  /** una nota con inviluppo semplice */
  function nota(dest: GainNode, tipo: OscillatorType, f: number, t: number, dur: number, vol: number, f2?: number) {
    const o = ctx!.createOscillator(), g = ctx!.createGain();
    o.type = tipo; o.frequency.setValueAtTime(f, t);
    if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.006);
    g.gain.exponentialRampToValueAtTime(vol * 0.55, t + Math.min(dur * 0.4, 0.12)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(dest); o.start(t); o.stop(t + dur + 0.02);
  }
  function soffio(dest: GainNode, t: number, dur: number, vol: number, filtro: number, tipo: BiquadFilterType = "highpass") {
    const s = ctx!.createBufferSource(), f = ctx!.createBiquadFilter(), g = ctx!.createGain();
    s.buffer = rumore; f.type = tipo; f.frequency.value = filtro;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(dest); s.start(t); s.stop(t + dur + 0.02);
  }

  return {
    prepara,
    imposta(o: { musica: boolean; volMusica: number; effetti: boolean; volEffetti: number }) {
      const riparte = o.musica && !musicaAccesa;
      musicaAccesa = o.musica; volMusica = o.volMusica; effettiAccesi = o.effetti; volEffetti = o.volEffetti;
      if (riparte && ctx) { tNota = tBattito = ctx.currentTime + 0.05; }
      volumi();
    },
    /** musica più bassa (menu di pausa) */
    abbassa(si: boolean) { abbassata = si; volumi(); },
    /** dalla prima nota (nuova partita, nuovo livello) */
    daCapo(livello: number) { bpm = Math.min(196, 132 + (livello - 1) * 8); iNota = 0; battito = 0; if (ctx) tNota = tBattito = ctx.currentTime + 0.08; },
    ferma() { if (ctx) tNota = tBattito = Infinity; },
    /** programma le note dei prossimi 0,3 secondi: si chiama a ogni fotogramma */
    suona() {
      if (!ctx || !musicaAccesa || ctx.state !== "running") return;
      const fino = ctx.currentTime + 0.3, b = 60 / bpm;
      if (tNota < ctx.currentTime - 1) tNota = tBattito = ctx.currentTime + 0.05; // tornato dopo una pausa lunga
      while (tNota < fino) { const [n, d] = MELODIA[iNota]; nota(musicaG, "square", freq(n), tNota, d * b * 0.92, 0.07); tNota += d * b; iNota = (iNota + 1) % MELODIA.length; }
      while (tBattito < fino) {
        const [r, q] = BASSO[Math.floor(battito / 4) % BASSO.length];
        nota(musicaG, "triangle", freq(battito % 2 ? q : r), tBattito, b * 0.8, 0.16);
        soffio(musicaG, tBattito + b / 2, 0.03, 0.035, 7000);
        if (battito % 4 === 0) soffio(musicaG, tBattito, 0.09, 0.08, 180, "lowpass");
        tBattito += b; battito++;
      }
    },
    effetto(e: Effetto, k = 1) {
      if (!ctx || !effettiAccesi || ctx.state !== "running") return;
      const t = ctx.currentTime + 0.005, E = effettiG;
      switch (e) {
        case "salto": nota(E, "square", 280, t, 0.12, 0.09, 620); break;
        case "pacco": nota(E, "square", 988 * k, t, 0.05, 0.08); nota(E, "square", 1319 * k, t + 0.05, 0.08, 0.08); break;
        case "prime": ["C6", "E6", "G6", "C7"].forEach((n, i) => nota(E, "square", freq(n) * k, t + i * 0.045, 0.08, 0.07)); break;
        case "consegna": nota(E, "sine", 1319, t, 0.45, 0.22); nota(E, "sine", 2637, t, 0.25, 0.06); nota(E, "sine", 1047, t + 0.16, 0.5, 0.2); break;
        case "perfetta": nota(E, "sine", 1568, t, 0.4, 0.22); nota(E, "sine", 3136, t, 0.2, 0.07); nota(E, "sine", 1319, t + 0.14, 0.45, 0.2); ["E7", "G7", "C8"].forEach((n, i) => nota(E, "square", freq(n), t + 0.2 + i * 0.04, 0.05, 0.035)); break;
        case "colpo": soffio(E, t, 0.25, 0.35, 900, "lowpass"); nota(E, "square", 160, t, 0.3, 0.16, 50); break;
        case "multa": soffio(E, t, 0.03, 0.3, 3000); soffio(E, t + 0.07, 0.05, 0.25, 5000); nota(E, "square", 1760, t + 0.12, 0.12, 0.05); break;
        case "unoUp": ["G5", "C6", "E6", "G6", "C7", "E7"].forEach((n, i) => nota(E, "square", freq(n), t + i * 0.07, 0.1, 0.07)); break;
        case "caffe": nota(E, "triangle", 300, t, 0.35, 0.2, 1200); break;
        case "clear": [["C5", 0], ["E5", 0.12], ["G5", 0.24], ["C6", 0.36], ["G5", 0.6], ["C6", 0.72]].forEach(([n, d]) => nota(E, "square", freq(n as string), t + (d as number), 0.2, 0.08)); nota(E, "triangle", freq("C3"), t + 0.72, 0.6, 0.2); break;
        case "gameover": [["G4", 0], ["E4", 0.3], ["C4", 0.6], ["G3", 0.9]].forEach(([n, d]) => nota(E, "square", freq(n as string), t + (d as number), 0.32, 0.08)); break;
        case "bip": nota(E, "square", 523, t, 0.12, 0.08); break;
        case "via": nota(E, "square", 1047, t, 0.3, 0.09); break;
        case "menu": nota(E, "square", 660, t, 0.04, 0.05); break;
        case "scegli": nota(E, "square", 880, t, 0.06, 0.07); nota(E, "square", 1320, t + 0.06, 0.08, 0.07); break;
        case "vuoto": nota(E, "square", 220, t, 0.15, 0.08, 180); break;
      }
    },
    sospendi(si: boolean) { if (!ctx) return; if (si) void ctx.suspend(); else void ctx.resume(); },
    chiudi() { void ctx?.close(); ctx = null; },
  };
}
export type Audio = ReturnType<typeof creaAudio>;
