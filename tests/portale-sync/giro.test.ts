import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { codiceSegnalibro, E_TELEFONO, FATTURE, FONTI_GIRO, PAGINA_TELEFONO, PERCORSI_PERMESSI, richiesta, richiestaOggi, VERSIONE_COMPLETA, VERSIONE_MINIMA, VERSIONE_SEGNALIBRO } from "@/lib/portale-sync/giro";
import { AZIONI_TELEFONO, eAzioneTelefono, RPC_TELEFONO } from "@/lib/portale-sync/azioniTelefono";
import { pianificaGiro } from "@/lib/portale-sync/pianificatore";

const codice = (sito: string) => decodeURIComponent(codiceSegnalibro(sito).slice("javascript:".length));
const codice2 = (modo: "giro" | "file") => decodeURIComponent(codiceSegnalibro("https://fleet.example.it", modo).slice("javascript:".length));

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
  it("premuto su una pagina del sito non fa letture: dice solo che funziona (prova del preferito dal telefono)", () => {
    const c = codice("https://fleet.example.it");
    expect(c).toContain('location.origin===SITO');
    expect(c).toContain('{tipo:"fleetdsp-preferito",versione:V},SITO');
    // la prova sta prima di tutto il resto: fuori da Amazon non si apre nessun riquadro e non parte nessuna lettura
    expect(c.indexOf("location.origin===SITO")).toBeLessThan(c.indexOf("createElement"));
    expect(c.indexOf("location.origin===SITO")).toBeLessThan(c.indexOf("fetch("));
  });
  it("versione per l'app Android: finestra a parte come dal computer, stesse letture e nient'altro", () => {
    const app = decodeURIComponent(codiceSegnalibro("https://fleet.example.it", "app").slice("javascript:".length));
    const pc = codice("https://fleet.example.it");
    expect(app).toContain("const TEL=false;");
    expect(app).toContain('window.open(SITO+"/giro-portale?app=1"');
    // a parte la finestra che apre, è lo stesso codice del preferito: stessi percorsi permessi, solo GET, origini controllate
    expect(app.replace("const TEL=false;", "").replace('"/giro-portale?app=1"', '"/giro-portale"')).toBe(pc.replace(/const TEL=[^;]+;/, ""));
    expect(app).not.toMatch(/method\s*:/);
  });
  it("versione 3: passa anche gli ZIP di Harmony, solo se iniziano con PK, e fa sempre e solo GET", () => {
    const c = decodeURIComponent(codiceSegnalibro("https://fleet.example.it").slice("javascript:".length));
    expect(c).toContain(`,V=${VERSIONE_SEGNALIBRO};`);
    expect(c).toContain('h.slice(0,2)==="PK"');
    expect(c).toContain('"/harmony/api/"');
    expect(c).not.toMatch(/method\s*:/);
    expect(c).not.toContain("document.cookie");
  });
});

describe("giro dal telefono (una scheda sola)", () => {
  const c = codice("https://fleet.example.it");
  it("sul telefono il preferito apre un riquadro del sito, non una finestra, e controlla le stesse origini", () => {
    expect(c).toContain(`const TEL=${E_TELEFONO};`);
    expect(c).toContain(`fr.src=SITO+"${PAGINA_TELEFONO}"`);
    expect(c).toContain("w=fr.contentWindow");
    // un solo controllo dei messaggi, lo stesso per finestra e riquadro
    expect(c.match(/addEventListener\("message"/g)).toHaveLength(1);
    expect(c).toContain("ev.origin!==SITO||ev.source!==w");
  });
  it("la barra con «Chiudi» la disegna il preferito, e dice se il riquadro non si apre", () => {
    expect(c).toContain('x.textContent="Chiudi"');
    expect(c).toContain("x.onclick=chiudi");
    expect(c).toContain("if(visto||!box)return");
    expect(c).toContain('m.tipo==="chiudi"');
  });
  it("tiene lo schermo acceso e non parte due volte", () => {
    expect(c).toContain('navigator.wakeLock.request("screen")');
    expect(c).toContain('if(document.getElementById("fleetdsp-giro")){return;}');
  });
  it("sul computer resta la finestra di sempre e il giro di recupero non usa mai il riquadro", () => {
    expect(c).toContain('window.open(SITO+"/giro-portale","fleetdsp_giro"');
    const f = codice2("file");
    expect(f).toContain("const TEL=false;");
  });
  it("chi ha il preferito del 16/12 sul computer non deve rifarlo: la versione completa è la 3", () => {
    expect(VERSIONE_COMPLETA).toBe(3);
    expect(VERSIONE_SEGNALIBRO).toBeGreaterThan(VERSIONE_COMPLETA);
    expect(VERSIONE_MINIMA).toBeLessThan(VERSIONE_COMPLETA);
  });
  it("con il biglietto passano solo le azioni del giro", () => {
    expect([...AZIONI_TELEFONO].sort()).toEqual(["chiudiGiro", "fattureDaPrendere", "importaHarmony", "pianoGiro", "pianoHarmony", "registraFattureGiro", "registraHarmonyGiro", "salvaLottoGiro"]);
    expect(eAzioneTelefono("impostaHarmony")).toBe(false);
    expect(eAzioneTelefono("constructor")).toBe(false);
    expect(eAzioneTelefono("pianoGiro")).toBe(true);
  });
  it("solo il riquadro del telefono si apre senza accesso; la pagina del biglietto e la finestra del giro no", () => {
    const m = readFileSync("src/middleware.ts", "utf8");
    const pubblici = [...m.slice(m.indexOf("PUBLIC_PATHS = ["), m.indexOf("];", m.indexOf("PUBLIC_PATHS = ["))).matchAll(/^\s*"([^"]+)"/gm)].map((x) => x[1]);
    expect(pubblici).toContain(PAGINA_TELEFONO);
    expect(RPC_TELEFONO.startsWith(PAGINA_TELEFONO + "/")).toBe(true);
    for (const p of ["/giro-portale", "/giro-portale/biglietto", "/portale-amazon"]) expect(pubblici.some((x) => p.startsWith(x))).toBe(false);
    // il riquadro si apre solo dentro la pagina del portale
    expect(readFileSync("next.config.ts", "utf8")).toContain('source: "/giro-portale/telefono", headers: [{ key: "Content-Security-Policy", value: "frame-ancestors https://logistics.amazon.it" }]');
  });
  it("la pagina del biglietto e l'indirizzo delle chiamate controllano chi può fare il giro", () => {
    expect(readFileSync("src/app/giro-portale/biglietto/page.tsx", "utf8")).toContain("await requireGiro()");
    const r = readFileSync("src/app/giro-portale/telefono/rpc/route.ts", "utf8");
    expect(r).toContain("leggiBiglietto"); expect(r).toContain("puoGiro(user)"); expect(r).toContain("eAzioneTelefono(b.azione)");
    // il biglietto ha una chiave di firma sua: non vale come cookie di accesso
    expect(readFileSync("src/lib/portale-sync/biglietto.ts", "utf8")).toContain("`${s}:${SCOPO}`");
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
