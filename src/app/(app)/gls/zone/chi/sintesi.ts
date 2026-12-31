import { cambioDaGuardare, chiSaAndare, type Abilita, type Candidato, type Livello, type Piano, type RigaPiano } from "@/domain/gls/chiInZona";
import { zonaScritta } from "@/domain/gls/zone";
import type { ZonaPiano } from "@/lib/gls/chiInZona";

/** Le frasi di «Chi mando in quale zona?» (docs/ux-guida/CARTA_TESTI.md): prima la risposta. */
export type RigaScelte = { z: ZonaPiano; sanno: Candidato[]; provati: Candidato[]; cambio: Candidato | null };
export const scelte = (a: Abilita, zone: readonly ZonaPiano[], attivi: readonly string[]): RigaScelte[] => zone.map((z) => { const c = chiSaAndare(a, z, attivi); return { z, ...c, cambio: cambioDaGuardare(c.sanno, z) }; });

export const giornate = (n: number) => (n === 1 ? "1 giornata" : `${n} giornate`);
/** «ci sa andare, 8 giornate». */
export const LIVELLO_SCRITTO: Record<Livello, string> = { conosce: "la conosce bene", sa: "ci sa andare", provato: "l'ha provata poco", mai: "non ci è mai stato" };
export const conosciuta = (livello: Livello, n: number) => (livello === "mai" ? LIVELLO_SCRITTO.mai : `${LIVELLO_SCRITTO[livello]}, ${giornate(n)}`);

export function rispostaScelte(r: readonly Pick<RigaScelte, "sanno">[]): { tono: "ok" | "guarda" | "neutro"; testo: string } {
  if (!r.length) return { tono: "neutro", testo: "Non lo so ancora: nessuna zona esce quasi tutti i giorni." };
  const nessuno = r.filter((x) => !x.sanno.length).length, sola = r.filter((x) => x.sanno.length === 1).length, coperte = r.length - nessuno - sola;
  if (!nessuno && !sola) return { tono: "ok", testo: `Sì. In tutte e ${r.length} le zone c'è più di una persona che ci sa andare.` };
  const pezzi = [sola ? `${sola === 1 ? "in 1 zona ci sa andare" : `in ${sola} zone ci sa andare`} una persona sola` : "", nessuno ? `in ${nessuno === 1 ? "1 zona" : `${nessuno} zone`} nessuno` : ""].filter(Boolean).join(", ");
  return { tono: "guarda", testo: `${coperte * 4 >= r.length * 3 ? "Quasi sempre" : "Non sempre"}. In ${coperte} zone su ${r.length} c'è già chi può sostituire; ${pezzi}.` };
}

const elenco = (x: readonly string[]) => (x.length < 2 ? x.join("") : `${x.slice(0, -1).join(", ")} e ${x.at(-1)}`);
/** La frase sopra il piano. `fuori` = titolari che oggi non ci sono o che si spostano. */
export function frasePiano(p: Piano): { tono: "ok" | "guarda"; testo: string } {
  const vuote = p.righe.filter((r) => !r.chi), deboli = p.righe.filter((r) => r.livello === "mai" || r.livello === "provato"), cambi = p.righe.filter((r) => r.chi && !r.solito);
  if (vuote.length) return { tono: "guarda", testo: `Non basta nessuno per ${elenco(vuote.map((r) => r.zona))}: ${vuote.length === 1 ? "resta scoperta" : "restano scoperte"}.` };
  if (deboli.length) return { tono: "guarda", testo: `Le zone sono tutte coperte, ma in ${elenco(deboli.map((r) => r.zona))} mandi qualcuno che le conosce poco.` };
  return { tono: "ok", testo: cambi.length ? "Sì, le zone sono tutte coperte da chi ci sa andare." : "Sì, ognuno va nella sua zona." };
}
/** Il testo da mandare a chi affida i giri. Solo nomi e zone: mai numeri sulle persone. */
export function testoPiano(p: Piano, zone: readonly ZonaPiano[], nome: (chi: string) => string, giorno: string): string {
  const di = new Map(zone.map((z) => [z.codice, zonaScritta(z.codice, z.nome)])), riga = (x: Piano["righe"][number]) => `${di.get(x.zona) ?? x.zona}: ${x.chi ? nome(x.chi) : "SCOPERTA"}`;
  const cambi = p.righe.filter((r) => !r.solito), soliti = p.righe.filter((r) => r.solito);
  return [`Zone GLS, ${giorno}`, ...(cambi.length ? ["", "Da guardare:", ...cambi.map(riga)] : []), ...(soliti.length ? ["", "Come sempre:", ...soliti.map(riga)] : [])].join("\n");
}
/** Il piano sulla mappa: il colore dice dove guardare. */
export const COLORE_PIANO = {
  scoperta: { tinta: "#d64545", nome: "scoperta" }, debole: { tinta: "#f47230", nome: "chi ci va la conosce poco" }, cambio: { tinta: "#257de0", nome: "un sostituto che ci sa andare" }, solito: { tinta: "#2e9e5b", nome: "l'autista di sempre" }, ferma: { tinta: "#98a2b3", nome: "oggi non esce" },
} as const;
export const comeCoperta = (r: Pick<RigaPiano, "chi" | "solito" | "livello"> | undefined): keyof typeof COLORE_PIANO => (!r ? "ferma" : !r.chi ? "scoperta" : r.livello === "mai" || r.livello === "provato" ? "debole" : r.solito ? "solito" : "cambio");
