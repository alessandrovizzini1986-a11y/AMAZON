import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { controlloMog, type ContrattoMog } from "@/domain/mog/mog";
import { fraseMogFermi, fraseSalvataggioMog, mogDaSalvare, mogFermi, righeEsitiMog, type ContoMog } from "@/domain/mog/salvataggio";
import { arrivaFinoA, siFermaPrima } from "@/domain/presenze/copertura";
import { ultimoGiornoLavorato, type Lavoratore } from "@/domain/presenze/lavoratori";

// Titolare 24/12/2026: la Verifica dell'ufficio salva il conto del monte ore, e le risposte delle station stanno solo lì.
// Persone, codici fiscali e tariffa inventati.
const leggi = (f: string) => readFileSync(f, "utf8");
const contratto = (cf: string, station: string): ContrattoMog => ({
  cf, nome: "Prova", cognome: cf.slice(3, 6), station, sito: "x", dataInizio: "2026-01-01", dataFine: "2027-03-31", pctMog: 50, oreMogMese: null, oreMogSett: null, giaConsolidato: null,
  rischioConsolidamento: null, mediaOreSemestre: null, ventiPctMog: null, meseProssimoConsolidamento: null, proroghe: null, oreRetribuite6m: null, oreEccedenti6m: null, mediaOreAnzianita: null,
  mesePrimoConsolidamento: null, meseConsolidato: null, supera20: null, pctDaConsolidare: null, nuovoMonteOre: null, nuovaPct: null, orarioSettConsolidato: null,
});
const A = "TSTAAA80A01H501X", B = "TSTBBB80A01H501X", TARIFFA = 21.5;
/** `ore` di Standard da lunedì a sabato di novembre 2026, fino al giorno `a`. */
const lav = (cf: string, a: number, ore: number): Lavoratore => ({
  nome: `PROVA ${cf.slice(3, 6)}`, cf, contratto: "MOG", driverId: "", matricola: "",
  giorni: Object.fromEntries(Array.from({ length: a }, (_, i) => `2026-11-${String(i + 1).padStart(2, "0")}`).filter((d) => new Date(`${d}T00:00:00Z`).getUTCDay() !== 0).map((d) => [d, { Standard: ore }])),
});
const conto = (station: string, cf: string, a: number, ore: number, finoA = "2026-11-30"): ContoMog => {
  const lavoratori = [lav(cf, a, ore)];
  return { station, fino: ultimoGiornoLavorato(lavoratori, finoA), esiti: controlloMog({ station, mese: "2026-11", lavoratori, contratti: [contratto(cf, station)], finoA, tariffa: TARIFFA }) };
};
const x = { finoA: "2026-11-30", oggi: "2026-12-01", tariffa: TARIFFA };

describe("la Verifica dell'ufficio salva il conto del monte ore", () => {
  it("le righe sono quelle del Fine mese, costo compreso", () => {
    // 25 giorni da lunedì a sabato × 2 ore = 50, contro 81,3: mancano 31,3 ore
    const c = conto("DER1", A, 30, 2), r = mogDaSalvare([c], x);
    expect(r).toEqual({ righe: righeEsitiMog(c.esiti), saltate: [] });
    expect(r.righe[0]).toMatchObject({ station: "DER1", cf: A, stato: "SOTTO MOG", computo: 50, costoIntegrazione: Math.round(31.3 * TARIFFA * 100) / 100 });
  });
  it("controllo settimanale e Fine mese salvano con la stessa regola, da soli e con il pulsante", () => {
    const b = leggi("src/app/(app)/presenze/BloccoMog.tsx");
    expect(b.match(/salvaEsitiMog\(/g)).toHaveLength(1); // un solo punto, dietro mogDaSalvare
    expect(b).toMatch(/const m = mogDaSalvare\(conti,[\s\S]{0,200}salvaEsitiMog\(\{ mese, righe: m\.righe/);
    expect([b.includes("manda(true)"), b.includes("await manda(false)")]).toEqual([true, true]);
  });
  it("un giorno che deve ancora venire si dice, senza dare la colpa al tracking", () => {
    // gennaio 2027 finisce di domenica: sabato 30 il tracking arriva fino in fondo, ma il mese non è finito
    expect(fraseSalvataggioMog({ righe: 0, salvate: 0, saltate: ["DER1"], finoA: "2027-01-31", oggi: "2027-01-30" })).toBe("Il conto non l'ho salvato: il 31/01 deve ancora venire. Rifai il controllo quando il periodo è finito.");
    const b = leggi("src/app/(app)/presenze/BloccoMog.tsx");
    expect([b.includes("futuro && "), b.includes("const da = intere.map(")]).toEqual([true, true]);
  });
  it("un tracking a metà si dice sopra i numeri, station per station", () => {
    const conti = [conto("DER1", A, 14, 4), conto("DER2", B, 30, 4), conto("DLO5", A, 14, 4), { station: "DLO2", esiti: [], fino: null }];
    expect(mogFermi(conti, "2026-11-30")).toEqual([{ station: "DER1", fino: "2026-11-14" }, { station: "DLO5", fino: "2026-11-14" }, { station: "DLO2", fino: null }]);
    expect(fraseMogFermi(mogFermi(conti, "2026-11-30"), "2026-11-30")).toBe("Non tutti i tracking dei somministrati arrivano al 30/11: quello di DLO2 non ha ore di lavoro, quello di DER1 e DLO5 si ferma al 14/11. Lì il conto non vale ancora: chi sembra sotto il monte ore può avere solo dei giorni non ancora scritti.");
    expect(fraseMogFermi([], "2026-11-30")).toBe("");
  });
  it("senza tariffa non parte niente: un'integrazione a zero spegnerebbe il semaforo", () => {
    for (const tariffa of [0, NaN]) expect(() => mogDaSalvare([conto("DER1", A, 30, 2)], { ...x, tariffa })).toThrow("tariffa");
  });
  it("una station con il tracking fermo prima non si salva, e le altre sì", () => {
    const r = mogDaSalvare([conto("DER1", A, 30, 4), conto("DER2", B, 10, 4), { station: "DLO2", esiti: [], fino: null }], x);
    expect([...new Set(r.righe.map((e) => e.station))]).toEqual(["DER1"]);
    expect(r.saltate).toEqual(["DER2", "DLO2"]);
    // la domenica in fondo non conta: il 29/11/2026 è domenica
    expect(mogDaSalvare([conto("DER1", A, 28, 4, "2026-11-29")], { ...x, finoA: "2026-11-29" }).saltate).toEqual([]);
  });
  it("un giorno solo di lavoro che manca basta a lasciarla fuori: quelle ore sembrerebbero un'integrazione", () => {
    // il 29/11/2026 è domenica: manca solo lunedì 30
    for (const a of [28, 29]) expect(mogDaSalvare([conto("DER1", A, a, 4)], x)).toEqual({ righe: [], saltate: ["DER1"] });
    // 31 dicembre: semifestivo, ma si lavora
    expect([arrivaFinoA("2026-12-30", "2026-12-31", "DER1"), arrivaFinoA("2026-12-31", "2026-12-31", "DER1")]).toEqual([false, true]);
    // domeniche, feste nazionali e patrono della station in fondo non contano; il patrono di un'altra station sì
    expect([arrivaFinoA("2026-12-24", "2026-12-27", "DER1"), arrivaFinoA("2026-10-10", "2026-10-11", "DER1"), arrivaFinoA("2026-09-28", "2026-09-29", "DER2"), arrivaFinoA("2026-09-28", "2026-09-29", "DER1")]).toEqual([true, true, true, false]);
    // i pacchi di Amazon tengono la loro regola: un giorno solo in fondo non conta
    expect(siFermaPrima("2026-12-30", "2026-12-31", "DER1")).toBe(false);
  });
  it("fino a un giorno che deve ancora venire non si salva: le ore di domani non sono monte ore mancato", () => {
    expect(mogDaSalvare([conto("DER1", A, 30, 4)], { ...x, oggi: "2026-11-20" })).toEqual({ righe: [], saltate: ["DER1"] });
  });
  it("l'ultimo giorno lavorato: le ferie scritte in anticipo non contano, né i giorni dopo quello controllato", () => {
    const l = lav(A, 20, 4);
    l.giorni["2026-11-27"] = { FERIE: 8 };
    expect([ultimoGiornoLavorato([l], "2026-11-30"), ultimoGiornoLavorato([l], "2026-11-10"), ultimoGiornoLavorato([], "2026-11-30")]).toEqual(["2026-11-20", "2026-11-10", null]);
  });
  it("Natale e domenica in fila non sono un tracking fermo, un sabato sì", () => {
    expect([siFermaPrima("2026-12-24", "2026-12-27", "DER1"), siFermaPrima("2026-12-23", "2026-12-27", "DER1"), siFermaPrima("2026-12-18", "2026-12-20", "DER1"), siFermaPrima("2026-12-19", "2026-12-20", "DER1")]).toEqual([false, true, true, false]);
  });
  it("la frase dice cosa è stato salvato e cosa no", () => {
    expect(fraseSalvataggioMog({ righe: 5, salvate: 5, saltate: [], finoA: "2026-11-30", oggi: "2026-12-01" })).toBe("Il conto è salvato: lo trovi in Cosa non torna e in Costo del personale Amazon → Consuntivo, «Integrazioni MOG».");
    expect(fraseSalvataggioMog({ righe: 5, salvate: 0, saltate: [], finoA: "2026-11-15", oggi: "2026-12-01" })).toBe("Resta il conto già salvato, che arriva più avanti nel mese.");
    expect(fraseSalvataggioMog({ righe: 5, salvate: 3, saltate: ["DER1", "DLO2"], finoA: "2026-11-30", oggi: "2026-12-01" })).toBe("Il conto è salvato: lo trovi in Cosa non torna e in Costo del personale Amazon → Consuntivo, «Integrazioni MOG». Per qualche station resta il conto già salvato, che arriva più avanti nel mese. Per DER1 e DLO2 non l'ho salvato: il tracking dei somministrati non arriva ancora fino al 30/11.");
    expect(fraseSalvataggioMog({ righe: 0, salvate: 0, saltate: ["DER1"], finoA: "2026-11-30", oggi: "2026-12-01" })).toBe("Per DER1 non l'ho salvato: il tracking dei somministrati non arriva ancora fino al 30/11.");
  });
  it("solo l'ufficio: un operations non riceve la tariffa e non salva; un errore non fa sembrare fallita la verifica", () => {
    const v = leggi("src/app/(app)/presenze/verifica/VerificaClient.tsx");
    expect(v).toContain("const salvaMog = canRun && !ops;");
    expect(v).toContain("salvaMog ? await caricaMog() : { ...(await mogPerVerifica()), tariffa: undefined }");
    // dopo che le righe sono salvate, dentro un try suo: se cade si dice tra gli avvisi e la verifica resta «salvata»
    expect(v).toMatch(/arrivata = "salvata";[\s\S]*if \(salvaMog && contiMog\.length\) try \{[\s\S]*?automatico: true[\s\S]*?\} catch \{ setAvvisi\(\(xs\) => \[\.\.\.xs, MOG_NON_SALVATO\]\); \}/);
    expect(leggi("src/app/(app)/costi/actions.ts").split("export async function salvaEsitiMog")[1]).toMatch(/^[\s\S]{0,300}assertCan\(user, "presenze\.run"\)/);
    expect(leggi("src/app/(app)/presenze/mogAction.ts").split("export async function caricaMog")[1]).toMatch(/^[\s\S]{0,120}assertCan\(user, "presenze\.run"\)/);
  });
});

describe("il controllo settimanale è solo un dettaglio", () => {
  const sett = leggi("src/app/(app)/presenze/settimanale/SettimanaleClient.tsx");
  it("niente salvataggio, niente messaggi alle station; la strada è la Verifica dello stesso mese", () => {
    expect(sett).not.toMatch(/salvaEsecuzione|CopiaMessaggio|Salva esecuzione|messaggioSettimanale|useAvvisoUscita/);
    expect(sett).toContain("Le richieste alle station si segnano nella Verifica");
    expect(sett).toContain("href={PASSO.verifica(p.a.slice(0, 7)).href}");
    expect(leggi("src/app/(app)/presenze/BloccoMog.tsx")).not.toMatch(/Copia riga|const teams/);
  });
  it("restano giorni, domeniche, giorni di fila, ore, monte ore, malattie ed Excel", () => {
    for (const t of ["giorni.map((d)", "Domeniche e giorni consecutivi", "ORE: giornate oltre 10 h", "<BloccoMog", "<MalattieMese", "excelSettimanale", "Riepilogo per station"]) expect(sett).toContain(t);
  });
  it("i controlli salvati prima si aprono ancora, solo per rileggerli; di nuovi non se ne salvano", () => {
    expect(sett).toContain("href={`/presenze/esecuzioni/${r.id}`}");
    // una lettura non riuscita non è «nessun controllo»
    expect(sett).toContain("!runs ?");
    expect(leggi("src/app/(app)/presenze/settimanale/page.tsx")).toContain("runs={runs}");
    expect(leggi("src/app/(app)/presenze/esecuzioni/[id]/page.tsx")).toContain('disabled={settimanale || !can(user, "presenze.run")}');
    expect(leggi("src/app/(app)/presenze/actions.ts")).toContain('tipo: z.literal("FINE_MESE")');
  });
  it("nessun testo dice che i semafori del monte ore aspettano il controllo settimanale", () => {
    for (const f of ["src/lib/semafori.ts", "src/app/(app)/costi/consuntivo/SezioneMog.tsx"]) expect(leggi(f), f).not.toMatch(/al primo controllo settimanale/);
    expect(leggi("src/lib/semafori.ts")).toContain("si aggiorna alla prossima Verifica tracking dell'ufficio");
  });
});
