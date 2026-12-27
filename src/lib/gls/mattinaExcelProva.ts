/**
 * L'Excel del controllo di ogni mattina con la giornata inventata della prova guidata (`src/content/provaMattina.ts`): stesso file,
 * stesse formule, nessun dato vero. I totali del «sito» si rifanno dagli stessi dati inventati, così la prova del nove ha un senso.
 */
import { DATI_PROVA, FERME_DEL, GIORNI_PROVA, GIORNO_PROVA, MESE_PROVA, PALMARI_PROVA, motiviDi } from "@/content/provaMattina";
import { conDeposito, nomeMotivo, palmariSotto, type IdGruppo, type RigaAperta } from "@/domain/gls/mattina";
import { MOTIVI_CONSEGNE, inFila } from "@/domain/gls/motivi";
import { REGOLE_DELLA_FAMIGLIA, regole } from "@/content/regoleGls";
import type { FamigliaPenale } from "@/domain/gls/penali";
import { DA_CONTESTARE, type DatiExcelMattina, type PenaleXls, type RigaXls, type VoceXls } from "./mattinaExcel";

const VOCE: Record<Exclude<IdGruppo, "tempo">, VoceXls> = { ritiri: "Ritiro da chiarire", giacenze: "Giacenza da aprire", consegne: "Consegna senza motivo", ferme: "Ferma da tre giorni", nap: "Ritiro a vuoto" };
const file = (genere: RigaAperta["genere"], data: string) => `${genere === "CONSEGNA" ? "consegne" : "ritiri"} inventati ${data.split("-").reverse().join("-")}.txt`;
const penale = (x: Pick<PenaleXls, "causale" | "famiglia" | "numero" | "euro" | "giorno" | "dove" | "dicono" | "file" | "riga"> & { id: FamigliaPenale; chiedo?: number }): PenaleXls => ({ mandato: "2026-12", causale: x.causale, famiglia: x.famiglia, numero: x.numero, euro: x.euro, giorno: x.giorno, dove: x.dove, dicono: x.dicono, esito: x.chiedo ? DA_CONTESTARE : "i nostri file non la smentiscono", chiedo: x.chiedo ?? null, file: x.file, riga: x.riga, sigle: regole(REGOLE_DELLA_FAMIGLIA[x.id]).map((r) => r.sigla).join(", ") });

export function datiExcelProva(scaricatoIl: string): DatiExcelMattina {
  const somma = (di: (g: (typeof GIORNI_PROVA)[number]) => number) => GIORNI_PROVA.reduce((a, g) => a + di(g), 0);
  const diOggi: RigaXls[] = (Object.entries(DATI_PROVA.righe) as [Exclude<IdGruppo, "tempo">, readonly RigaAperta[]][]).flatMap(([gruppo, xs]) => xs.map((r) => ({
    giorno: GIORNO_PROVA, gruppo, voce: r.motivo === "senzaEsito" && gruppo === "consegne" ? "Consegna senza esito" as const : VOCE[gruppo], chiave: r.chiave, pda: r.pda, zona: r.zona, motivo: nomeMotivo(r), data: r.data, ora: r.ora, file: file(r.genere, r.data), riga: r.riga, rivista: null, dopo: null, sistemata: false })));
  // le due consegne senza motivo di ogni giorno prima: il giorno dopo sono andate a buon fine, quindi non contano più
  const diPrima: RigaXls[] = GIORNI_PROVA.slice(0, -1).flatMap((g, i) => [0, 1].map((k) => ({ giorno: g.data, gruppo: "consegne" as const, voce: "Consegna senza motivo" as const, chiave: `E3 8000${i}${k}00`, pda: 105 + i, zona: null, motivo: nomeMotivo({ genere: "CONSEGNA", motivo: "senzaMotivo" }), data: g.data, ora: 700 + k * 40, file: file("CONSEGNA", g.data), riga: 60 + k, rivista: GIORNI_PROVA[i + 1].data, dopo: "riuscita" as const, sistemata: false })));
  const righe = [...diOggi, ...diPrima], penali = [
    penale({ id: "orario", causale: "Express 12", famiglia: "Consegne a orario fatte tardi", numero: "E3 70000015", euro: 30, giorno: "2026-10-20", dove: "palmare 110", dicono: "Consegnata alle 12:08, con 8 minuti di ritardo: per la regola di GLS sono 15 €, ne ha messi 30.", chiedo: 15, file: file("CONSEGNA", "2026-10-20"), riga: 215 }),
    penale({ id: "nap", causale: "NAP senza firma leggibile", famiglia: "Prova del passaggio che manca (NAP)", numero: "E3 7000000025", euro: 25, giorno: "2026-12-03", dove: "zona B4", dicono: "Ritiro non fatto il 03/12: non c'era niente da ritirare.", file: file("RITIRO", "2026-12-03"), riga: 25 }),
    penale({ id: "ritiro", causale: "Ritiro senza esito", famiglia: "Ritiri non fatti o chiusi male", numero: "E3 7000000033", euro: 15, giorno: "2026-12-10", dove: "zona C1", dicono: "Ritiro senza esito il 10/12.", file: file("RITIRO", "2026-12-10"), riga: 33 }),
  ];
  return {
    mese: GIORNO_PROVA.slice(0, 7), nome: `${MESE_PROVA}, dati inventati`, scaricatoIl, inCorso: true, righe, penali, penaliDi: "di dicembre 2026", scade: "Scade il 30/01/2027: chiedi indietro 15 €, GLS ne ha messi 30 €.", alGiorno: null, giorniSenzaStampe: 0, senzaStampe: "", senzaMandato: "", senzaReport: "",
    giorni: GIORNI_PROVA.map((g) => ({ data: g.data, affidate: g.affidate, consegnate: g.consegnate, deposito: g.deposito, previsti: g.previsti, stampaConsegne: "sì", stampaRitiri: "sì", fermeDel: g.data === GIORNO_PROVA ? FERME_DEL : null, azione: "", ticket: "", nota: "", risposta: "", ...(g.data === GIORNO_PROVA ? { cause: "", tempo: null, stato: "da fare", chiusaDa: "" } : { cause: "Clienti assenti o indirizzi sbagliati", tempo: 0, stato: "chiusa", chiusaDa: "Il titolare" }) })),
    palmari: PALMARI_PROVA, motivi: GIORNI_PROVA.flatMap((g) => inFila(motiviDi(g), MOTIVI_CONSEGNE).map((m) => ({ data: g.data, nome: m.nome, noi: m.daGuardare, quanti: m.quanti }))),
    sito: { affidate: somma((g) => g.affidate), consegnate: somma((g) => g.consegnate), resaContratto: conDeposito(GIORNI_PROVA)!.resa, penali: penali.reduce((a, p) => a + p.euro, 0), nonRiuscite: somma((g) => g.affidate - g.consegnate), inMeno: GIORNI_PROVA.reduce((a, g) => a + palmariSotto(PALMARI_PROVA.filter((p) => p.data === g.data), PALMARI_PROVA.filter((p) => p.data < g.data)).reduce((x, p) => x + p.perse, 0), 0), daChiudere: righe.filter((r) => r.gruppo !== "ferme").length },
  };
}
