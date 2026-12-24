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
};

export function confrontaPortali(file: PortaleDaFile[], salvati: PortaleSalvato[]): ConfrontoPortali {
  const sito = new Map(salvati.map((p) => [p.portale, p]));
  // lo stesso nome due volte nel file: si salva in fila, vale l'ultima riga (ma una password scritta prima resta)
  const righe = new Map<string, PortaleDaFile>();
  for (const r of file) { const n = r.portale.trim(), prima = righe.get(n); righe.set(n, { ...r, password: r.password || prima?.password || null }); }
  const out: ConfrontoPortali = { nuovi: [], aggiornati: [], password: [], tolti: [] };
  for (const [n, r] of righe) {
    const s = sito.get(n);
    if (!s) { out.nuovi.push(n); continue; }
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
    `Nel file ci sono ${uno(c.nuovi.length, "portale nuovo", "portali nuovi")} e ${uno(c.aggiornati.length, "portale che il sito ha già e che verrà aggiornato", "portali che il sito ha già e che verranno aggiornati")}.`,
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
