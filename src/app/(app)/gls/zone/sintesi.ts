import type { DatiZone, RigaZona } from "@/lib/gls/zone";
import { MIN_GIORNI_MAPPA, SPESSO } from "@/domain/gls/mappaZone";
import { giudicate, sopra, type Voce, type ZonaPersona } from "@/domain/gls/zonaPersona";
import { MIN_GIORNATE_RUOLO, NOME_RUOLO_GLS, type PersonaZone, type Ruolo } from "@/domain/gls/zone";

/** Le frasi di «Zone di GLS» (docs/ux-guida/CARTA_TESTI.md): prima la risposta. */
export const SETTIMANE_ZONE = [8, 13] as const;
/** Regola del titolare (30/12/2026): si scrive in piccolo nella pagina e in ogni Excel. */
export const NOTA_USO = "Questi dati servono a organizzare il lavoro e a formare, non a fare contestazioni alle persone.";
/** La «i» della mappa, uguale in tutte le pagine che la mostrano. */
export const COME_MAPPA = `Il terreno è diviso in punti di circa 260 metri. Ognuno va alla zona che ci consegna più spesso, in almeno due giorni; una zona vista meno di ${MIN_GIORNI_MAPPA} giorni non si disegna. «Si torna indietro spesso» = contando anche i punti attaccati, almeno ${SPESSO.tornate} pacchi tornati e ${String(SPESSO.volte).replace(".", ",")} volte la media della zona. È un segnale: su 100 punti così, 68 restano sopra la media anche negli altri giorni, presi a caso 41. I numeri sono di Bettermile, quelli ufficiali restano i mandati.`;
/** Le zone che escono davvero: una vista solo pochi giorni non si giudica. */
export const zoneVere = <T extends { giorni: number }>(zone: readonly T[]) => zone.filter((z) => z.giorni >= MIN_GIORNATE_RUOLO);

export function rispostaZone(d: Pick<DatiZone, "zone">): { tono: "ok" | "guarda" | "neutro"; testo: string } {
  const z = zoneVere(d.zone), senza = z.filter((x) => !x.titolare);
  if (!z.length) return { tono: "neutro", testo: `Non lo so ancora: nessuna zona è uscita almeno ${MIN_GIORNATE_RUOLO} giorni.` };
  if (!senza.length) return { tono: "ok", testo: z.length === 1 ? "Sì, l'unica zona uscita ha un titolare." : `Sì, tutte e ${z.length} le zone hanno un titolare.` };
  const nomi = senza.map((x) => x.codice), elenco = nomi.length <= 6 ? `: ${nomi.length === 1 ? nomi[0] : `${nomi.slice(0, -1).join(", ")} e ${nomi.at(-1)}`}` : "";
  return { tono: "guarda", testo: `${senza.length * 4 <= z.length ? "Quasi" : "No"}. ${z.length - senza.length} zone su ${z.length} hanno un titolare. ${senza.length === 1 ? "Ne manca una" : `Ne mancano ${senza.length}`}${elenco}.` };
}
export const quantiRuoli = (p: readonly Pick<PersonaZone, "ruolo">[]): Record<Ruolo, number> => p.reduce((o, x) => ({ ...o, [x.ruolo]: o[x.ruolo] + 1 }), { titolare: 0, jolly: 0, nuovo: 0, poche: 0, senzaZona: 0 } as Record<Ruolo, number>);
/** «Titolare di B6», «Jolly in 7 zone», «Va in 2 zone». */
export function ruoloScritto(p: PersonaZone): string {
  if (p.ruolo === "titolare") return `Titolare di ${p.titolareDi.join(" e ")}`;
  if (p.ruolo === "jolly") return `Jolly in ${p.zone.length} ${p.zone.length === 1 ? "zona" : "zone"}`;
  if (p.ruolo === "poche") return `Va in ${p.zone.length} ${p.zone.length === 1 ? "zona" : "zone"}`;
  return NOME_RUOLO_GLS[p.ruolo];
}
export function rispostaZona(z: Pick<RigaZona, "titolare" | "sostituto" | "presenze" | "giorni" | "decisoNessuno">, nome: (chi: string) => string): string {
  const p = z.titolare && z.presenze.find((x) => x.chi === z.titolare!.chi), altri = z.presenze.length - (p ? 1 : 0);
  if (z.titolare) return `${nome(z.titolare.chi)}: ${p ? `${p.giorni} giorni su ${z.giorni}` : "in questo periodo non ci è andato"}.${z.sostituto ? ` Quando manca, di solito ci va ${nome(z.sostituto)}.` : altri ? ` Gli altri giorni ci ${altri === 1 ? "è andata un'altra persona" : `sono andate ${altri} persone diverse`}.` : ""}`;
  if (z.decisoNessuno) return `Nessuno, per scelta: ci sono andate ${z.presenze.length} persone.`;
  if (z.giorni < MIN_GIORNATE_RUOLO) return `Non lo so ancora: la zona è uscita solo ${z.giorni} ${z.giorni === 1 ? "giorno" : "giorni"}.`;
  const primo = z.presenze[0];
  return primo ? `Nessuno. Ci sono andate ${z.presenze.length} persone, e chi ci va di più ha fatto ${primo.giorni} giorni su ${z.giorni}.` : "Non lo so: nel log manca chi guidava.";
}
export const TIPO_SCRITTO: Record<string, string> = { FURGONE: "Furgone", ELETTRICO: "Furgone elettrico", CASSONATO: "Cassonato", SPONDA: "Sponda", MOTRICE: "Motrice" };

/** «È la zona o la persona?»: undefined = lettura non riuscita, null = nessun log. */
export function rispostaZonaPersona(d: ZonaPersona | null | undefined): { tono: "guarda" | "ok" | "neutro"; testo: string } {
  if (d === undefined) return { tono: "neutro", testo: "Non te lo so dire: non riesco a leggere i dati adesso. Ricarica la pagina." };
  const z = d ? giudicate(d.zone) : [], p = d ? giudicate(d.persone) : [];
  if (!z.length && !p.length) return { tono: "neutro", testo: "Non lo so ancora: servono più giornate con autisti diversi nella stessa zona." };
  const nz = sopra(z).length, np = sopra(p).length, zone = nz === 1 ? "1 zona" : `${nz} zone`, autisti = np === 1 ? "1 autista" : `${np} autisti`;
  if (!nz && !np) return { tono: "ok", testo: "Né l'una né l'altra: dove si può confrontare, niente esce dal normale." };
  if (!np) return { tono: "guarda", testo: `La zona. Si torna con più pacchi in ${zone} su ${z.length}, chiunque ci vada.` };
  if (!nz) return { tono: "guarda", testo: `La persona. ${autisti} su ${p.length} ${np === 1 ? "torna" : "tornano"} con più pacchi degli altri, nelle stesse zone.` };
  return { tono: "guarda", testo: `Tutte e due. In ${zone} su ${z.length} si torna con più pacchi, chiunque ci vada. E ${autisti} su ${p.length} ${np === 1 ? "torna" : "tornano"} con più pacchi degli altri, nelle stesse zone.` };
}
const cifra = (x: number) => Math.abs(x).toLocaleString("it-IT", { minimumFractionDigits: 1, maximumFractionDigits: 1, useGrouping: "always" } as Intl.NumberFormatOptions);
/** «+7,3 ogni 100 pacchi». */
export const ogniCento = (v: Voce) => (v.quota === null ? "—" : `${v.quota < 0 ? "−" : "+"}${cifra(v.quota * 100)}`);
export const ESITO_SCRITTO = { sopra: "Più pacchi riportati", normale: "Nel normale", nonSiSa: "Non si può dire" } as const;
/** Una riga nella scheda della zona. */
export function fraseZonaDifficile(v: Voce | undefined): string {
  if (!v || v.esito === "nonSiSa") return "Non si può dire se la zona è difficile: ha poche giornate, o ci vanno quasi sempre le stesse persone.";
  return v.esito === "sopra" ? `Sì, è una zona difficile: ${cifra(v.quota! * 100)} pacchi in più riportati ogni 100, chiunque ci vada.` : "No, qui si torna con i pacchi come nelle altre zone.";
}
/** Una riga nella scheda dell'autista. */
export function frasePersonaZone(v: Voce | undefined): string {
  if (!v || v.esito === "nonSiSa") return "Non si può dire quanto pesa la zona: ha poche giornate dove vanno anche altri.";
  return v.esito === "sopra" ? `Tolta la zona, riporta ${cifra(v.quota! * 100)} pacchi in più ogni 100 rispetto agli altri: non è solo la zona.` : "Tolta la zona, riporta pacchi come gli altri.";
}
