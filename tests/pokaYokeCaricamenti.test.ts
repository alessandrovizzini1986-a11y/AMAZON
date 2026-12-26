import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { avvisoNonSalvato, segnoFile } from "@/domain/forecast/nonSalvati";

/** Tutti i .tsx sotto una cartella. */
function file(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => { const p = join(dir, n); return statSync(p).isDirectory() ? file(p) : p.endsWith(".tsx") ? [p] : []; });
}

describe("caricamenti poka-yoke (titolare 18/12/2026)", () => {
  // Un file letto che aspetta la conferma non deve sembrare caricato: l'anteprima viene in vista e uscire senza salvare avvisa.
  it("ogni zona di caricamento con un'anteprima da confermare usa useDaConfermare (o almeno l'avviso di uscita)", () => {
    const conAnteprima = file("src/app").filter((p) => { const s = readFileSync(p, "utf8"); return s.includes("<Dropzone") && /<ConfrontoPrima|<NonAncoraSalvato|Conferma e (salva|carica)/.test(s); });
    expect(conAnteprima.length).toBeGreaterThanOrEqual(6);
    const senza = conAnteprima.filter((p) => !/useDaConfermare|useAvvisoUscita/.test(readFileSync(p, "utf8")));
    expect(senza).toEqual([]);
  });
  // «Protetta» = l'anteprima viene in vista e chi esce senza salvare riceve l'avviso.
  const leggi = (p: string) => readFileSync(p, "utf8");
  const protetta = (s: string) => /useDaConfermare/.test(s) || (/useInVista/.test(s) && /useAvvisoUscita/.test(s));
  /** Le zone che non hanno un'anteprima da confermare, per scelta: chi ne aggiunge una deve dire perché. */
  const SENZA_ANTEPRIMA: Record<string, string> = {
    "carburante-telepass/area-c/AreaCClient.tsx": "salva subito, e l'esito compare sotto la zona",
    "carburante-telepass/q8/Q8Client.tsx": "non è un file da confermare ma un'elaborazione, con il suo «Salva» e l'avviso di uscita",
    "carburante-telepass/telepass/TelepassClient.tsx": "come il Q8: elaborazione con il suo «Salva» e l'avviso di uscita",
    "costi/fine-mese/FineMeseClient.tsx": "calcolo con il suo «Salva» e l'avviso di uscita",
    "costi/meta-mese/MetaMeseClient.tsx": "stima a video: i tracking vanno nell'archivio e non c'è altro da salvare",
    "divise-dpi/DpiClient.tsx": "salva subito: si aggiungono solo gli inventari nuovi",
    "telefoni/censimento/CensimentoClient.tsx": "salva subito: il file si ricarica quante volte si vuole",
    "presenze/gls/VerificaGlsClient.tsx": "controllo a video: dei file non si salva niente",
    "presenze/gls/zucchetti/CompilaZucchettiClient.tsx": "prepara un file da scaricare, con i suoi «Va bene così»",
  };
  it("ogni zona di caricamento è protetta, oppure è tra le eccezioni con il suo perché", () => {
    const zone = file("src/app").filter((p) => leggi(p).includes("<Dropzone")).map((p) => p.replace(/^src\/app\/\(app\)\//, ""));
    expect(zone.length).toBeGreaterThanOrEqual(20);
    const scoperte = zone.filter((p) => !protetta(leggi(`src/app/(app)/${p}`)));
    expect(scoperte.sort()).toEqual(Object.keys(SENZA_ANTEPRIMA).sort());
  });
  it("anche i caricamenti senza la zona da trascinare (import iniziale, giro di recupero, officine) aspettano la conferma", () => {
    for (const p of ["import/ImportWizard.tsx", "portale-amazon/FileRecupero.tsx", "officine/CaricaCentri.tsx"]) {
      const s = leggi(`src/app/(app)/${p}`);
      expect(s, p).toContain("useDaConfermare"); expect(s, p).toContain("<NonAncoraSalvato");
    }
  });
  it("un avviso di uscita solo per componente: useDaConfermare ha già il suo", () => {
    for (const p of file("src/app")) { const s = leggi(p); if (s.includes("useDaConfermare")) expect(s, p).not.toContain("useAvvisoUscita("); }
  });
  it("l'avviso a chi ha trascinato dice «hai trascinato», agli altri dice chi è stato, e porta il segno del file", () => {
    const f = { nome: "PROF_52_next.xlsx", da: "Utente di prova" };
    expect(avvisoNonSalvato(f, true, "18/12 alle 12:15").testo).toMatch(/^Hai trascinato PROF_52_next\.xlsx il 18\/12 alle 12:15/);
    expect(avvisoNonSalvato(f, false, "18/12 alle 12:15").testo).toMatch(/^Utente di prova ha trascinato/);
    expect(avvisoNonSalvato(f, true, "x").titolo).toBe("Un file delle rotte previste aspetta di essere salvato");
    expect(`/fatture-amazon/forecast?file=${"a".repeat(64)}&zona=x`).toContain(segnoFile("a".repeat(64)));
  });
});
