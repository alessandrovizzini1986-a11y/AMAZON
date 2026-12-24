import "server-only";
import { db } from "@/lib/db";
import { personeGls, type PersonaGls } from "@/domain/gls/autisti";

/** Le persone GLS che il sito conosce, per riconoscere chi guidava: dipendenti (cedolini e case) e somministrati. */
export async function personeGlsNote(): Promise<PersonaGls[]> {
  const [cedolini, case_, std] = await Promise.all([
    db.bustaCedolino.findMany({ where: { station: "GLS", gruppo: "SIC" }, select: { meseBusta: true, codice: true, cf: true, nome: true, dataAssunzione: true, dataCessazione: true } }),
    db.casaLavoratore.findMany({ where: { station: "GLS" }, select: { chiave: true, nome: true } }),
    db.stdContratto.findMany({ where: { cliente: "GLS" }, select: { matricola: true, cognome: true, nome: true, dataInizio: true, primaFine: true, fineProroga: true, dataRealeFine: true } }),
  ]);
  return personeGls({ cedolini, case_, std });
}
