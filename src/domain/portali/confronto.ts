/**
 * Portali fornitori: cosa cambia se si salva un file, e se un nome scritto a mano c'è già. Il sito non sa se una password del
 * file è diversa da quella salvata (al browser le password non arrivano mai): dice solo quante ne sostituirebbe.
 */
export type PortaleSalvato = { portale: string; url: string | null; username: string | null; note: string | null; haPassword: boolean };
export type PortaleDaFile = { portale: string; url: string | null; username: string | null; password: string | null; note: string | null };

export type ConfrontoPortali = {
  nuovi: string[]; aggiornati: string[];
  /** portali con una password sia nel file sia sul sito: salvando vale quella del file */
  password: string[];
  /** portali a cui il file toglierebbe l'indirizzo, l'utente o le note, perché lì la cella è vuota */
  tolti: string[];
  /** nomi nuovi che somigliano a un portale già salvato: ne nascerebbe un secondo */
  simili: { nuovo: string; portale: string }[];
  /** portali della telematica, per chi non li gestisce: il sito rifiuta tutto il file */
  riservati: string[];
};

/** `riservato`: quali portali chi carica non può gestire (gli accessi alla telematica, per chi non è super admin). */
export function confrontaPortali(file: PortaleDaFile[], salvati: PortaleSalvato[], riservato: (portale: string) => boolean = () => false): ConfrontoPortali {
  const sito = new Map(salvati.map((p) => [p.portale, p]));
  // lo stesso nome due volte nel file: si salva in fila, vale l'ultima riga (ma una password scritta prima resta)
  const righe = new Map<string, PortaleDaFile>();
  for (const r of file) { const n = r.portale.trim(), prima = righe.get(n); righe.set(n, { ...r, password: r.password || prima?.password || null }); }
  const out: ConfrontoPortali = { nuovi: [], aggiornati: [], password: [], tolti: [], simili: [], riservati: [] };
  for (const [n, r] of righe) {
    // la pagina a chi non li gestisce non li mostra: non si può dire se sono nuovi
    if (riservato(n)) { out.riservati.push(n); continue; }
    const s = sito.get(n);
    if (!s) {
      const simile = nomeGiaPresente(n, [...sito.keys()]);
      out.nuovi.push(n); if (simile) out.simili.push({ nuovo: n, portale: simile.portale });
      continue;
    }
    out.aggiornati.push(n);
    if (r.password && s.haPassword) out.password.push(n);
    if ((s.url && !r.url) || (s.username && !r.username) || (s.note && !r.note)) out.tolti.push(n);
  }
  return out;
}

const uno = (n: number, s: string, p: string) => (n === 1 ? `1 ${s}` : `${n} ${p}`);

/** Le frasi dell'anteprima, dalla più importante: solo nomi di portali, mai utenti o password. */
export function frasiPortali(c: ConfrontoPortali): string[] {
  return [
    ...(c.riservati.length ? [`Questo file non si può salvare: ci sono anche gli accessi alla telematica (${c.riservati.join(", ")}), che gestisce solo il super admin. Togli ${c.riservati.length === 1 ? "quella riga" : "quelle righe"} dal file, o fallo caricare a lui.`] : []),
    `Portali nuovi nel file: ${c.nuovi.length ? `${c.nuovi.length} (${c.nuovi.join(", ")})` : "nessuno"}. Già nel sito, da aggiornare: ${c.aggiornati.length || "nessuno"}.`,
    ...c.simili.map((x) => `«${x.nuovo}» somiglia a «${x.portale}», che c'è già: salvando ne nasce un secondo. Se è lo stesso, scrivilo nel file come nel sito.`),
    ...(c.password.length ? [`${uno(c.password.length, "portale ha una password nel file: sostituirà quella salvata", "portali hanno una password nel file: sostituirà quella salvata")} (${c.password.join(", ")}).`] : []),
    ...(c.tolti.length ? [`${uno(c.tolti.length, "portale ha nel file una cella vuota dove il sito ha un dato: indirizzo, utente o note si cancellano", "portali hanno nel file una cella vuota dove il sito ha un dato: indirizzo, utente o note si cancellano")} (${c.tolti.join(", ")}).`] : []),
  ];
}

const piatto = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");

/**
 * Un nome scritto a mano c'è già? `uguale`: stesso nome, salvando si cambia quel portale. Altrimenti è lo stesso nome scritto un
 * po' diverso (maiuscole, spazi, punti): salvando ne nascerebbe un secondo.
 */
export function nomeGiaPresente(nome: string, portali: string[]): { portale: string; uguale: boolean } | null {
  const n = nome.trim();
  if (!n) return null;
  if (portali.includes(n)) return { portale: n, uguale: true };
  const p = piatto(n), simile = p ? portali.find((x) => piatto(x) === p) : undefined;
  return simile ? { portale: simile, uguale: false } : null;
}
