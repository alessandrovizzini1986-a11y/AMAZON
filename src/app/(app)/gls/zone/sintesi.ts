import type { DatiZone, RigaZona } from "@/lib/gls/zone";
import { MIN_GIORNATE_RUOLO, NOME_RUOLO_GLS, type PersonaZone, type Ruolo } from "@/domain/gls/zone";

/** Le frasi di «Zone di GLS» (docs/ux-guida/CARTA_TESTI.md): prima la risposta. */
export const SETTIMANE_ZONE = [8, 13] as const;
/** Regola del titolare (30/12/2026): si scrive in piccolo nella pagina e in ogni Excel. */
export const NOTA_USO = "Questi dati servono a organizzare il lavoro e a formare, non a fare contestazioni alle persone.";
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
