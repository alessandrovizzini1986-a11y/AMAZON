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
  it("l'avviso a chi ha trascinato dice «hai trascinato», agli altri dice chi è stato, e porta il segno del file", () => {
    const f = { nome: "PROF_52_next.xlsx", da: "Utente di prova" };
    expect(avvisoNonSalvato(f, true, "18/12 alle 12:15").testo).toMatch(/^Hai trascinato PROF_52_next\.xlsx il 18\/12 alle 12:15/);
    expect(avvisoNonSalvato(f, false, "18/12 alle 12:15").testo).toMatch(/^Utente di prova ha trascinato/);
    expect(avvisoNonSalvato(f, true, "x").titolo).toContain("non salvato");
    expect(`/fatture-amazon/forecast?file=${"a".repeat(64)}&zona=x`).toContain(segnoFile("a".repeat(64)));
  });
});
