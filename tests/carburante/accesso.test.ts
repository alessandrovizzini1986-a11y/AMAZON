import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { apreTessere, assertTessere, soloTessere } from "@/domain/carburante/accesso";
import { passiGasolio } from "@/content/tourGasolio";

const leggi = (p: string) => readFileSync(p, "utf8"), QUI = "src/app/(app)/carburante-telepass/";

describe("chi apre le tessere del gasolio", () => {
  it("l'ufficio come sempre; un operations solo se è in elenco; gli altri mai, nemmeno con il segno", () => {
    expect(apreTessere({ role: "ADMIN" })).toBe(true); expect(apreTessere({ role: "CONTROLLO" })).toBe(true);
    expect(apreTessere({ role: "OPERATIONS" })).toBe(false); expect(apreTessere({ role: "OPERATIONS", gasolio: true })).toBe(true);
    for (const role of ["GLS_PENALI", "RESP_MEZZI", "DRIVER"] as const) expect(apreTessere({ role, gasolio: true }), role).toBe(false);
    expect(() => assertTessere({ role: "OPERATIONS" })).toThrow();
  });
  it("a lui si aprono solo la pagina e il dettaglio, non Q8, Telepass e carte", () => {
    for (const p of ["/carburante-telepass/tessere", "/carburante-telepass/tessere/dettaglio"]) expect(soloTessere(p), p).toBe(true);
    for (const p of ["/carburante-telepass", "/carburante-telepass/q8", "/carburante-telepass/telepass", "/carburante-telepass/anagrafiche", "/carburante-telepass/tessere-vecchie", "/giro-q8"]) expect(soloTessere(p), p).toBe(false);
  });
  it("ogni porta passa di qui; le altre azioni di Q8 e Telepass tengono il permesso dell'ufficio", () => {
    for (const f of ["tessere/page.tsx", "tessere/dettaglio/page.tsx"]) expect(leggi(QUI + f), f).toContain("assertTessere(user)");
    const az = leggi(`${QUI}tessere/actions.ts`);
    expect(az.match(/assertTessere\(/g)?.length).toBe(az.match(/export async function/g)?.length);
    expect(leggi(`${QUI}actions.ts`)).not.toContain("assertTessere");
    expect(leggi("src/lib/auth.ts")).toContain("user.gasolio && soloTessere(percorso)");
  });
});

describe("giro guidato delle tessere del gasolio", () => {
  const passi = passiGasolio("Prova");
  it("benvenuto, tappe, riepilogo; i bersagli sono nella pagina; frasi brevi", () => {
    expect(passi[0].tipo).toBe("benvenuto"); expect(passi.at(-1)!.tipo).toBe("fine");
    const pagina = leggi(`${QUI}tessere/page.tsx`);
    for (const p of passi) { if (p.bersaglio) expect(pagina, p.bersaglio).toContain(`"${p.bersaglio}"`); for (const t of p.testo) expect(t.length, p.id).toBeLessThan(190); }
  });
  it("dice che è un segnale, mai furto o frode", () => {
    const tutto = JSON.stringify(passi); expect(tutto).toContain("non una prova"); expect(tutto).not.toMatch(/furt|frod|ladr/i);
  });
});
