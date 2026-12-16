import { describe, it, expect } from "vitest";
import { codiceSegnalibro, FATTURE, FONTI_GIRO, PERCORSI_PERMESSI, richiesta, richiestaOggi, VERSIONE_SEGNALIBRO } from "@/lib/portale-sync/giro";
import { pianificaGiro } from "@/lib/portale-sync/pianificatore";

const codice = (sito: string) => decodeURIComponent(codiceSegnalibro(sito).slice("javascript:".length));

describe("segnalibro del giro", () => {
  it("è JavaScript valido e parla solo con il sito indicato", () => {
    const c = codice("https://fleet.example.it/qualcosa");
    expect(() => new Function(c)).not.toThrow();
    expect(c).toContain('"https://fleet.example.it"');
    expect(c).toContain("/giro-portale");
    expect(c).not.toMatch(/fleet\.example\.it\/qualcosa/);
  });
  it("controlla l'origine dei messaggi e fa solo GET sui percorsi permessi", () => {
    const c = codice("https://fleet.example.it");
    expect(c).toContain("ev.origin!==SITO||ev.source!==w");
    expect(c).not.toMatch(/method\s*:\s*["'](POST|PUT|DELETE)/i);
    for (const p of PERCORSI_PERMESSI) expect(c).toContain(p);
    expect(c).not.toMatch(/document\.cookie|localStorage/);
  });
  it("risponde al saluto con la sua versione e passa i PDF senza leggerli", () => {
    const c = codice("https://fleet.example.it");
    expect(c).toContain(`V=${VERSIONE_SEGNALIBRO}`);
    expect(c).toContain('m.tipo==="ciao"');
    expect(c).toContain("%PDF-");
    expect(c).toContain("r.pdf?[r.pdf]:r.zip?[r.zip]:[]");
  });
  it("versione 3: passa anche gli ZIP di Harmony, solo se iniziano con PK, e fa sempre e solo GET", () => {
    const c = decodeURIComponent(codiceSegnalibro("https://fleet.example.it").slice("javascript:".length));
    expect(c).toContain(",V=3;");
    expect(c).toContain('h.slice(0,2)==="PK"');
    expect(c).toContain('"/harmony/api/"');
    expect(c).not.toMatch(/method\s*:/);
    expect(c).not.toContain("document.cookie");
  });
});

describe("giro di recupero su file", () => {
  it("il preferito del recupero apre la finestra in modo file, con un nome suo", () => {
    const c = codice("https://fleet.example.it");
    const f = decodeURIComponent(codiceSegnalibro("https://fleet.example.it", "file").slice("javascript:".length));
    expect(c).toContain('"/giro-portale"'); expect(c).toContain('"fleetdsp_giro"');
    expect(f).toContain('"/giro-portale?modo=file"'); expect(f).toContain('"fleetdsp_recupero"');
    expect(() => new Function(f)).not.toThrow();
  });
});

describe("fatture nel giro", () => {
  it("le letture delle fatture sono sui percorsi permessi, il PDF chiede il formato pdf", () => {
    for (const r of [FATTURE.regioni(), FATTURE.elenco("R1", "APPROVED", "PAID_V2"), FATTURE.pdf("D-1")]) expect(PERCORSI_PERMESSI.some((p) => r.percorso.startsWith(p))).toBe(true);
    expect(FATTURE.pdf("D-1")).toMatchObject({ formato: "pdf", parametri: { draftInvoiceNumber: "D-1" } });
    expect(FATTURE.elenco("R1", "APPROVED", "PAID_V2").parametri).toEqual({ approvalStatus: "APPROVED", batchType: "EMPTY", regionId: "R1", status: "PAID_V2" });
  });
});

describe("richieste del giro", () => {
  const stazioni = [{ codice: "DER1", serviceAreaId: "sa-1" }, { codice: "DLO2", serviceAreaId: "sa-2" }];
  it("ogni chiamata del pianificatore diventa una lettura su un percorso permesso", () => {
    const { chiamate } = pianificaGiro(FONTI_GIRO, ["DER1", "DLO2"], new Map(), "2026-12-12", 500);
    expect(chiamate.length).toBe(500);
    for (const c of chiamate) {
      const r = richiesta(c, "PROF", stazioni);
      expect(PERCORSI_PERMESSI.some((p) => r.percorso.startsWith(p))).toBe(true);
      expect(Object.values(r.parametri).join(" ")).not.toMatch(/\{\w+\}/);
    }
  });
  it("rotte di un giorno chiuso: storico; rotte di oggi: dato live", () => {
    const c = { fonte: "rotte_giorno", stazione: "DLO2", periodi: ["2026-12-10"], da: "2026-12-10", a: "2026-12-10", motivo: "recente" as const };
    expect(richiesta(c, "PROF", stazioni).parametri).toMatchObject({ historicalDay: "true", localDate: "2026-12-10", serviceAreaId: "sa-2" });
    expect(richiestaOggi("2026-12-12", stazioni[0]).parametri).toMatchObject({ historicalDay: "false", localDate: "2026-12-12", serviceAreaId: "sa-1" });
  });
  it("il pianificatore del giro non tocca ancora Harmony, piano mensile e scorecard PDF; le fatture hanno un passo a parte", () => {
    expect(FONTI_GIRO.map((f) => f.id)).not.toEqual(expect.arrayContaining(["harmony_giorno"]));
    expect(FONTI_GIRO.some((f) => ["harmony_giorno", "piano_mensile", "scorecard_pdf", "fatture"].includes(f.id))).toBe(false);
  });
});
