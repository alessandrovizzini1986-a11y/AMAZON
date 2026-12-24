import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ultimoMeseIntero, type RigaConto } from "@/domain/conto/economico";
import { fraseAssenti } from "@/domain/personale/certificati";
import type { Stato } from "@/domain/statoDato";

const riga = (stato: Stato, margine: number | null = 10) => ({ margine, completezza: { stato, ricaviFinoAl: null, mancanti: [], stime: [] } }) as unknown as RigaConto;

describe("risposte che dicono quanto sanno (studio del 24/12/2026)", () => {
  it("il Conto economico si apre sull'ultimo mese intero, non su quello appena finito e ancora a metà", () => {
    const conti = [{ mese: "2026-09", riga: riga("definitivo") }, { mese: "2026-10", riga: riga("stima") }, { mese: "2026-11", riga: riga("parziale", -5) }, { mese: "2026-12", riga: riga("definitivo") }];
    expect(ultimoMeseIntero(conti, "2026-11")).toBe("2026-10");
    expect(ultimoMeseIntero([{ mese: "2026-11", riga: riga("mancante") }, { mese: "2026-10", riga: riga("definitivo", null) }], "2026-11")).toBeNull();
  });
  it("zero malati con i certificati vecchi non è «nessuno»", () => {
    expect(fraseAssenti(0, "2026-12-19", "2026-12-24")).toBe("Non lo so: i certificati arrivano fino al 19/12. Di quelli che ho nessuno copre oggi, ma chi si è ammalato dopo non c'è.");
    expect(fraseAssenti(12, "2026-12-19", "2026-12-24")).toBe("Oggi sono in malattia almeno 12 persone. I certificati arrivano fino al 19/12: chi si è ammalato dopo non lo so.");
    expect(fraseAssenti(0, "2026-12-24", "2026-12-24")).toBe("Oggi non è in malattia nessuno.");
  });
  it("sul telefono un riquadro intero non diventa un pulsante in riga", () => {
    const css = readFileSync("src/app/globals.css", "utf8");
    expect(css).toMatch(/main a\[class\*="rounded"\]:not\(\[class~="block"\][^{]*\{ display: inline-flex/);
    expect(css).not.toMatch(/main a\[class\*="rounded"\], main a\[class\*="btn"\] \{[^}]*inline-flex/);
  });
});
