import { describe, it, expect } from "vitest";
import fs from "node:fs";
import { cosaServe, fileAttesi, fileMancanti, giornoScritto, promemoriaDi, prossimeScadenze, scadenzeDelMese, terzoLunedi, testoPromemoria } from "@/domain/presenze/scadenzeOperations";

// Titolare 22/12/2026: «ricorda loro 3 giorni prima della scadenza di caricare tutto, con notifiche su PC e cellulare:
// il venerdì prima del terzo lunedì di ogni mese e 3 giorni prima del primo del mese successivo, e anche il giorno stesso».
const giornoSettimana = (s: string) => new Date(`${s}T00:00:00Z`).getUTCDay();

describe("scadenze degli operations: quali giorni", () => {
  it("il terzo lunedì è sempre un lunedì tra il 15 e il 21", () => {
    for (let anno = 2026; anno <= 2030; anno++) for (let mese = 1; mese <= 12; mese++) {
      const t = terzoLunedi(anno, mese), g = Number(t.slice(8));
      expect(giornoSettimana(t), t).toBe(1);
      expect(g >= 15 && g <= 21, t).toBe(true);
    }
    expect(terzoLunedi(2026, 12)).toBe("2026-12-21");
    expect(terzoLunedi(2027, 1)).toBe("2027-01-18");
    expect(terzoLunedi(2027, 2)).toBe("2027-02-15"); // il mese comincia di lunedì
    expect(terzoLunedi(2027, 3)).toBe("2027-03-15");
  });
  it("ogni mese ha due scadenze: il suo terzo lunedì e il primo del mese dopo", () => {
    expect(scadenzeDelMese("2027-01")).toEqual([{ tipo: "META", giorno: "2027-01-18", mese: "2027-01" }, { tipo: "FINE", giorno: "2027-02-01", mese: "2027-01" }]);
    expect(scadenzeDelMese("2026-12")[1]).toEqual({ tipo: "FINE", giorno: "2027-01-01", mese: "2026-12" });
  });
  it("le prossime da oggi, in ordine (oggi compreso)", () => {
    expect(prossimeScadenze("2026-12-22").map((s) => s.giorno)).toEqual(["2027-01-01", "2027-01-18"]);
    expect(prossimeScadenze("2027-01-18").map((s) => s.giorno)).toEqual(["2027-01-18", "2027-02-01"]);
    expect(prossimeScadenze("2027-01-19").map((s) => s.giorno)).toEqual(["2027-02-01", "2027-02-15"]);
  });
});

describe("scadenze degli operations: quando parte il promemoria", () => {
  it("il venerdì prima del terzo lunedì e il lunedì stesso", () => {
    expect(promemoriaDi("2027-01-15")).toEqual([{ scadenza: { tipo: "META", giorno: "2027-01-18", mese: "2027-01" }, quando: "PRIMA" }]);
    expect(giornoSettimana("2027-01-15")).toBe(5);
    expect(promemoriaDi("2027-01-18")).toEqual([{ scadenza: { tipo: "META", giorno: "2027-01-18", mese: "2027-01" }, quando: "OGGI" }]);
  });
  it("tre giorni prima del primo del mese dopo e il primo stesso, anche a cavallo dell'anno e a febbraio", () => {
    expect(promemoriaDi("2026-12-29")).toEqual([{ scadenza: { tipo: "FINE", giorno: "2027-01-01", mese: "2026-12" }, quando: "PRIMA" }]);
    expect(promemoriaDi("2027-01-01")).toEqual([{ scadenza: { tipo: "FINE", giorno: "2027-01-01", mese: "2026-12" }, quando: "OGGI" }]);
    expect(promemoriaDi("2027-02-26")[0]).toMatchObject({ scadenza: { giorno: "2027-03-01", mese: "2027-02" }, quando: "PRIMA" });
    expect(promemoriaDi("2028-02-27")[0]).toMatchObject({ scadenza: { giorno: "2028-03-01" }, quando: "PRIMA" }); // anno bisestile
  });
  it("negli altri giorni niente, e in un anno sono 48 promemoria: quattro al mese", () => {
    for (const g of ["2027-01-14", "2027-01-16", "2027-01-17", "2027-01-19", "2027-01-28", "2027-01-30", "2027-01-31", "2027-02-02"]) expect(promemoriaDi(g), g).toEqual([]);
    let n = 0;
    for (let d = new Date("2027-01-01T00:00:00Z"); d.getUTCFullYear() === 2027; d.setUTCDate(d.getUTCDate() + 1)) n += promemoriaDi(d.toISOString().slice(0, 10)).length;
    expect(n).toBe(48);
  });
});

describe("scadenze degli operations: cosa dice il promemoria", () => {
  const meta = { tipo: "META" as const, giorno: "2027-01-18", mese: "2027-01" }, fine = { tipo: "FINE" as const, giorno: "2027-02-01", mese: "2027-01" };
  it("a metà mese servono i due tracking; a fine mese anche l'export Zucchetti", () => {
    expect(fileAttesi(meta, ["DER1"]).map((f) => f.cosa)).toEqual(["SIC", "STD"]);
    expect(fileAttesi(fine, ["DER1", "DER2"]).map((f) => `${f.station} ${f.cosa}`)).toEqual(["DER1 SIC", "DER1 STD", "DER1 ZUCCHETTI", "DER2 SIC", "DER2 STD", "DER2 ZUCCHETTI"]);
    expect(fileMancanti(fine, ["DER1"], [{ station: "DER1", cosa: "SIC" }, { station: "DER2", cosa: "STD" }]).map((f) => f.cosa)).toEqual(["STD", "ZUCCHETTI"]);
  });
  it("dice il giorno in parole, cosa serve e cosa manca per le sue station", () => {
    expect(giornoScritto("2027-01-18")).toBe("lunedì 18 gennaio");
    expect(giornoScritto("2027-01-01")).toBe("venerdì 1° gennaio");
    const t = testoPromemoria({ scadenza: meta, quando: "PRIMA" }, ["DLO5", "DVN1"], [{ station: "DVN1", cosa: "STD" }], null);
    expect(t.titolo).toBe("Tra 3 giorni scade il caricamento dei tracking: lunedì 18 gennaio");
    expect(t.testo).toBe("Entro lunedì 18 gennaio servono i tracking di gennaio aggiornati di DLO5 e DVN1, dipendenti e somministrati, e la verifica fatta. Sul sito manca ancora: DVN1 tracking dei somministrati.");
    expect(t.href).toBe("/presenze/archivio?mese=2027-01");
    const o = testoPromemoria({ scadenza: fine, quando: "OGGI" }, ["DER1"], [], "2027-01-30");
    expect(o.titolo).toBe("Scade oggi la chiusura dei tracking di gennaio (lunedì 1° febbraio)");
    expect(o.testo).toMatch(/^Entro oggi servono i tracking completi di gennaio di DER1, gli export Zucchetti, la verifica e il controllo con Zucchetti\. Sul sito i file ci sono già tutti \(l'ultimo caricato il 30\/01\): se li hai aggiornati dopo, ricaricali\.$/);
    // i quattro promemoria di un mese hanno quattro titoli diversi: è il titolo che impedisce di mandarlo due volte
    const titoli = [testoPromemoria({ scadenza: meta, quando: "PRIMA" }, [], [], null), testoPromemoria({ scadenza: meta, quando: "OGGI" }, [], [], null), testoPromemoria({ scadenza: fine, quando: "PRIMA" }, [], [], null), testoPromemoria({ scadenza: fine, quando: "OGGI" }, [], [], null)].map((x) => x.titolo);
    expect(new Set(titoli).size).toBe(4);
    expect(cosaServe(meta, [])).toBe("i tracking di gennaio aggiornati, dipendenti e somministrati, e la verifica fatta");
  });
});

describe("scadenze degli operations: l'invio", () => {
  const leggi = (p: string) => fs.readFileSync(p, "utf8");
  it("parte la mattina con un lavoro suo, e il suo indirizzo si apre senza sessione ma con il segreto", () => {
    const cron = JSON.parse(leggi("vercel.json")).crons as { path: string; schedule: string }[];
    expect(cron.filter((c) => c.path === "/api/presenze/promemoria").map((c) => c.schedule)).toEqual(["0 6 * * *", "0 7 * * *"]);
    expect(leggi("src/middleware.ts")).toContain('"/api/presenze/promemoria"');
    expect(leggi("src/app/api/presenze/promemoria/route.ts")).toMatch(/CRON_SECRET[\s\S]*ricordaScadenzeOperations/);
  });
  it("va solo agli operations attivi già entrati nel sito, una volta sola, nel sito e sul telefono", () => {
    const lib = leggi("src/lib/presenze/scadenzeOperations.ts");
    expect(lib).toMatch(/role: "OPERATIONS", active: true, deveCambiarePassword: false/);
    expect(lib).toMatch(/notificaUtente\.findFirst\(\{ where: \{ userId: u\.id, titolo: t\.titolo \}/);
    expect(lib).toMatch(/notificaUtente\.create[\s\S]*inviaPush\(\[u\.id\]/);
    // legge solo le schede dei file, mai il contenuto
    expect(lib).not.toMatch(/presenzeFileParte|contenuto/);
  });
});
