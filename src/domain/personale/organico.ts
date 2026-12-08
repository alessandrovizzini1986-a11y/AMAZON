/**
 * Incroci tra l'organico del file HR e il resto del sito: nessun dato si inventa, si confronta quello che c'è.
 * - chi è uscito ma ha ancora un telefono o una SIM a suo nome → da ritirare;
 * - contratti a termine che scadono a breve → da decidere;
 * - organico contro anagrafica costi (CDL): chi manca e chi non c'è più → la stima SIC è sbagliata finché non si aggiorna.
 */
export type Persona = { cf: string; matricola: string; cognome: string; nome: string; station: string; mansione: string; dataCessazione: Date | null; causaCessazione: string; scadenzaTd: Date | null; dataAssunzione: Date | null };
export type Dispositivo = {
  tipo: "Telefono" | "SIM"; assegnatario: string | null; station: string | null; stato: string | null; cosa: string;
  /** situazione corretta a mano dalla pagina Telefoni e SIM (o dalla chat): vince sullo stato scritto nel file */
  manuale?: string | null;
};
export type RigaCdl = { cf: string; cognome: string; nome: string; station: string };

/** Nome senza accenti, apostrofi e ordine: "Rossi Mario" e "MARIO ROSSI" sono la stessa persona. */
export const chiaveNome = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase().replace(/[^A-Z ]/g, " ").split(/\s+/).filter(Boolean).sort().join(" ");

const GIORNO = 864e5;
/** In forza alla data: senza cessazione o con la cessazione dopo quel momento. Regola unica per Cruscotto e incroci dell'organico. */
export const inForzaAl = (p: { dataCessazione: Date | null }, al: Date) => !p.dataCessazione || p.dataCessazione.getTime() > al.getTime();
/** Persone in forza alla data per station; `station` permette di accorpare (il Cruscotto usa dsAmazon). */
export function inForzaPerStation(organico: { station: string; dataCessazione: Date | null }[], al: Date, station: (s: string) => string = (s) => s): Record<string, number> {
  const out: Record<string, number> = {};
  for (const p of organico) if (inForzaAl(p, al)) { const s = station(p.station); out[s] = (out[s] ?? 0) + 1; }
  return out;
}
/** Un dispositivo reso, rotto, a rotazione o di scorta non è più in mano alla persona. La correzione a mano vince sul file. */
const inMano = (d: Pick<Dispositivo, "stato" | "manuale">) =>
  d.manuale ? !["ROTAZIONE", "SCORTA", "DISMESSO"].includes(d.manuale) : !/RESTITUIT|ROTTO|ROTAZIONE|BACKUP|SMARRIT|FURTO/i.test(d.stato ?? "");

export function controlliOrganico(organico: Persona[], dispositivi: Dispositivo[], cdl: RigaCdl[], oggi: Date, giorniTd = 60) {
  const perNome = new Map<string, Dispositivo[]>();
  for (const d of dispositivi) {
    if (!d.assegnatario?.trim() || !inMano(d)) continue;
    const k = chiaveNome(d.assegnatario);
    perNome.set(k, [...(perNome.get(k) ?? []), d]);
  }
  const usciti = organico.filter((p) => p.dataCessazione && p.dataCessazione.getTime() <= oggi.getTime() + 30 * GIORNO).sort((a, b) => b.dataCessazione!.getTime() - a.dataCessazione!.getTime());
  const daRitirare = usciti.map((p) => ({ persona: p, dispositivi: perNome.get(chiaveNome(`${p.cognome} ${p.nome}`)) ?? [] })).filter((x) => x.dispositivi.length > 0);
  const inScadenza = organico
    .filter((p) => !p.dataCessazione && p.scadenzaTd && p.scadenzaTd.getTime() >= oggi.getTime() - GIORNO && p.scadenzaTd.getTime() <= oggi.getTime() + giorniTd * GIORNO)
    .map((p) => ({ persona: p, giorni: Math.round((p.scadenzaTd!.getTime() - oggi.getTime()) / GIORNO) }))
    .sort((a, b) => a.giorni - b.giorni);
  const attivi = organico.filter((p) => inForzaAl(p, oggi));
  const cfCdl = new Set(cdl.map((c) => c.cf)), cfOrg = new Map(organico.map((p) => [p.cf, p]));
  // la stessa persona può avere il codice fiscale scritto diverso nei due file: vale anche il nome
  const nomiCdl = new Set(cdl.map((c) => chiaveNome(`${c.cognome} ${c.nome}`)).filter(Boolean)), nomiOrg = new Map(organico.map((p) => [chiaveNome(`${p.cognome} ${p.nome}`), p]));
  const mancanoInCdl = cdl.length ? attivi.filter((p) => !cfCdl.has(p.cf) && !nomiCdl.has(chiaveNome(`${p.cognome} ${p.nome}`))) : [];
  // in CDL ma non più in organico, oppure usciti: per la stima sono costo che non c'è più
  const delOrganico = new Set(organico.map((p) => p.station)); // l'anagrafica costi ha anche altri appalti (GLS): quelli non si toccano
  const cdlDaTogliere = cdl.filter((c) => delOrganico.has(c.station)).filter((c) => { const p = cfOrg.get(c.cf) ?? nomiOrg.get(chiaveNome(`${c.cognome} ${c.nome}`) || "-"); return !p || (!!p.dataCessazione && p.dataCessazione.getTime() <= oggi.getTime()); });
  const stationDiversa = cdl.flatMap((c) => { const p = cfOrg.get(c.cf); return p && p.station !== c.station ? [{ persona: p, cdl: c.station }] : []; });
  const stations = [...new Set(organico.map((p) => p.station))].sort();
  const perStation = stations.map((s) => {
    const q = attivi.filter((p) => p.station === s);
    return { station: s, attivi: q.length, autisti: q.filter((p) => /AUTISTA/i.test(p.mansione)).length, usciti: usciti.filter((p) => p.station === s).length, aTermine: q.filter((p) => p.scadenzaTd).length };
  });
  return { usciti, daRitirare, inScadenza, mancanoInCdl, cdlDaTogliere, stationDiversa, perStation, attivi: attivi.length };
}
export type Controlli = ReturnType<typeof controlliOrganico>;
