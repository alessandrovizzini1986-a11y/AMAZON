import { describe, expect, it } from "vitest";
import { promemoriaPortale } from "@/domain/costoPacco/promemoria";

const g = (s: string) => new Date(`${s}T19:00:00Z`);
describe("promemoria del portale Amazon", () => {
  it("parte dal settimo giorno dopo l'ultimo caricamento, una volta ogni 6 giorni", () => {
    expect(promemoriaPortale({ ora: g("2026-12-15"), ultimoImport: g("2026-12-09"), ultimoAvviso: null })).toBeNull();
    expect(promemoriaPortale({ ora: g("2026-12-16"), ultimoImport: g("2026-12-09"), ultimoAvviso: null })?.urgente).toBe(false);
    expect(promemoriaPortale({ ora: g("2026-12-17"), ultimoImport: g("2026-12-09"), ultimoAvviso: g("2026-12-16") })).toBeNull();
    expect(promemoriaPortale({ ora: g("2026-12-22"), ultimoImport: g("2026-12-09"), ultimoAvviso: g("2026-12-16") })).not.toBeNull();
  });
  it("urgente oltre 45 giorni o se non c'è mai stato un caricamento", () => {
    expect(promemoriaPortale({ ora: g("2027-02-01"), ultimoImport: g("2026-12-09"), ultimoAvviso: null })?.urgente).toBe(true);
    expect(promemoriaPortale({ ora: g("2027-02-01"), ultimoImport: null, ultimoAvviso: null })?.testo).toContain("nessun caricamento");
  });
});
