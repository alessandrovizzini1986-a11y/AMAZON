import { eccezioni, residuo, riferimentoDi, type Blocco } from "@/domain/raccordo";

/** Le grandezze che la pagina confronta sempre: se una non c'è, il suo file manca (non vuol dire che torna). */
const ATTESI: Record<string, string> = { sic: "i dipendenti", std: "i somministrati", mezzi: "i furgoni" };

export type EsitoBlocco = { confrontati: number; nonTornano: number; mancano: number };

/** Di una grandezza: quanti totali si confrontano con il riferimento, quanti non tornano, a quanti manca un dato. */
export function esitoBlocco(b: Blocco): EsitoBlocco {
  const rif = riferimentoDi(b), r = b.voci.filter((v) => !v.riferimento && !v.aParte).map((v) => residuo(v, rif));
  return { confrontati: r.length, nonTornano: r.filter((x) => x !== null && x !== 0).length, mancano: r.filter((x) => x === null).length };
}

/** La riga di riassunto di una grandezza chiusa. */
export function fraseBlocco(b: Blocco): string {
  const e = esitoBlocco(b);
  const fine = [e.nonTornano ? `${e.nonTornano} non ${e.nonTornano === 1 ? "torna" : "tornano"}` : "", e.mancano ? `a ${e.mancano} manca un dato` : ""].filter(Boolean).join(" · ");
  return `${e.confrontati} ${e.confrontati === 1 ? "totale a confronto" : "totali a confronto"}: ${fine || (e.confrontati === 1 ? "torna" : "tornano tutti")}`;
}

/**
 * I totali tornano? «Sì» solo se nessuno ha una differenza senza spiegazione e a nessuno manca un dato: un confronto che non si
 * è potuto fare non torna e non «non torna», manca. Una differenza spiegata può essere da sistemare: allora è «quasi».
 */
export function fraseTotali(blocchi: Blocco[]): { testo: string; tono: "ok" | "warn" | "danger" } {
  const e = blocchi.map(esitoBlocco), somma = (f: (x: EsitoBlocco) => number) => e.reduce((a, x) => a + f(x), 0);
  const non = somma((x) => x.nonTornano), mancano = somma((x) => x.mancano), ecc = eccezioni(blocchi).length;
  const assenti = Object.entries(ATTESI).filter(([id]) => !blocchi.some((b) => b.id === id)).map(([, nome]) => nome);
  const daSistemare = ecc ? `${ecc} ${ecc === 1 ? "differenza" : "differenze"} da sistemare` : "";
  const manca = [mancano ? `a ${mancano} ${mancano === 1 ? "totale" : "totali"} manca un dato` : "", assenti.length ? `non si confrontano ${assenti.join(" e ")} perché manca il file` : ""].filter(Boolean).join(", e ");
  if (non) return { testo: `No: ${non} ${non === 1 ? "totale non torna" : "totali non tornano"}${ecc ? ` e ${ecc === 1 ? "c'è" : "ci sono"} ${daSistemare}` : ""}.${manca ? ` In più ${manca}.` : ""}`, tono: "danger" };
  if (manca) return { testo: `Non so dirlo per tutti: ${manca}. ${somma((x) => x.confrontati) > mancano ? `Gli altri tornano${daSistemare ? `, con ${daSistemare}` : ""}.` : ""}`.trim(), tono: "warn" };
  return daSistemare ? { testo: `Quasi: ogni differenza ha una spiegazione, ma ${ecc === 1 ? "una va sistemata" : `${ecc} vanno sistemate`}.`, tono: "warn" } : { testo: "Sì, i totali tornano tutti.", tono: "ok" };
}

/** Il riassunto di «Rotte: Harmony contro fattura»: quanti confronti (settimana e station) e quanti con una differenza. */
export function fraseRotteHarmony(confronti: number, diversi: number): string {
  if (confronti === 1) return `1 confronto tra settimana e station: ${diversi ? "con una differenza" : "uguale"}`;
  return `${confronti} confronti tra settimana e station: ${diversi ? `${diversi} con una differenza` : "tutti uguali"}`;
}
