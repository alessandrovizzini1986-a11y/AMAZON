import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { confrontaPortali, frasiPortali, nomeGiaPresente } from "@/domain/portali/confronto";

const salvato = (portale: string, x = {}) => ({ portale, url: "https://esempio.it", username: "ufficio", note: null, haPassword: true, ...x });
const riga = (portale: string, x = {}) => ({ portale, url: "https://esempio.it", username: "ufficio", password: null as string | null, note: null, ...x });

describe("portali: cosa cambia con il file", () => {
  const sito = [salvato("Alfa"), salvato("Beta", { haPassword: false }), salvato("Gamma", { note: "orari" })];
  it("divide nuovi e aggiornati e conta le password che verrebbero sostituite", () => {
    const c = confrontaPortali([riga("Alfa", { password: "segreta1" }), riga("Beta", { password: "segreta2" }), riga("Delta", { password: "segreta3" })], sito);
    expect(c).toEqual({ nuovi: ["Delta"], aggiornati: ["Alfa", "Beta"], password: ["Alfa"], tolti: [] });
  });
  it("dice a quali portali il file toglierebbe un dato", () => {
    expect(confrontaPortali([riga("Gamma"), riga("Alfa", { url: null })], sito).tolti).toEqual(["Gamma", "Alfa"]);
  });
  it("lo stesso nome due volte nel file è un portale solo, e una password scritta prima resta", () => {
    expect(confrontaPortali([riga("Alfa", { password: "x" }), riga("Alfa")], sito)).toMatchObject({ aggiornati: ["Alfa"], password: ["Alfa"] });
  });
  it("le frasi non contengono mai utenti o password", () => {
    const f = frasiPortali(confrontaPortali([riga("Alfa", { password: "segreta1", username: "nuovoutente" })], sito));
    expect(f[1]).toBe("1 portale ha una password nel file: sostituirà quella salvata (Alfa).");
    expect(f.join(" ")).not.toMatch(/segreta1|nuovoutente|ufficio/);
  });
});

describe("portali: un nome che c'è già", () => {
  it("riconosce lo stesso nome e lo stesso nome scritto un po' diverso", () => {
    expect(nomeGiaPresente(" Alfa ", ["Alfa"])).toEqual({ portale: "Alfa", uguale: true });
    expect(nomeGiaPresente("al-fa", ["Alfa"])).toEqual({ portale: "Alfa", uguale: false });
    expect(nomeGiaPresente("Alfa Due", ["Alfa"])).toBeNull();
    expect(nomeGiaPresente("  ", ["Alfa"])).toBeNull();
  });
});

describe("portali: la password non arriva al browser", () => {
  it("la pagina passa solo se c'è, e il modulo di «Modifica» la lascia vuota", () => {
    const pagina = readFileSync("src/app/(app)/portali/page.tsx", "utf8"), client = readFileSync("src/app/(app)/portali/PortaliClient.tsx", "utf8");
    expect(pagina).toContain("haPassword: !!p.passwordCifrata");
    expect(pagina.match(/passwordCifrata/g)).toHaveLength(1);
    expect(client).toMatch(/const inModulo = .*password: null/);
  });
});
