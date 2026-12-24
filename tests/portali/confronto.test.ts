import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { confrontaPortali, frasiPortali, nomeGiaPresente } from "@/domain/portali/confronto";
import { riservato } from "@/lib/telematica/riservato";

const salvato = (portale: string, x = {}) => ({ portale, url: "https://esempio.it", username: "ufficio", note: null, haPassword: true, ...x });
const riga = (portale: string, x = {}) => ({ portale, url: "https://esempio.it", username: "ufficio", password: null as string | null, note: null, ...x });

describe("portali: cosa cambia con il file", () => {
  const sito = [salvato("Alfa"), salvato("Beta", { haPassword: false }), salvato("Gamma", { note: "orari" })];
  it("divide nuovi e aggiornati e conta le password che verrebbero sostituite", () => {
    const c = confrontaPortali([riga("Alfa", { password: "segreta1" }), riga("Beta", { password: "segreta2" }), riga("Delta", { password: "segreta3" })], sito);
    expect(c).toEqual({ nuovi: ["Delta"], aggiornati: ["Alfa", "Beta"], password: ["Alfa"], tolti: [], simili: [], riservati: [] });
  });
  it("dice a quali portali il file toglierebbe un dato", () => {
    expect(confrontaPortali([riga("Gamma"), riga("Alfa", { url: null })], sito).tolti).toEqual(["Gamma", "Alfa"]);
  });
  it("lo stesso nome due volte nel file è un portale solo, e una password scritta prima resta", () => {
    expect(confrontaPortali([riga("Alfa", { password: "x" }), riga("Alfa")], sito)).toMatchObject({ aggiornati: ["Alfa"], password: ["Alfa"] });
  });
  it("dice i nomi dei nuovi, e se uno somiglia a un portale che c'è già", () => {
    const f = frasiPortali(confrontaPortali([riga("al fa"), riga("Delta"), riga("Beta")], sito));
    expect(f[0]).toBe("Portali nuovi nel file: 2 (al fa, Delta). Già nel sito, da aggiornare: 1.");
    expect(f[1]).toMatch(/^«al fa» somiglia a «Alfa», che c'è già: salvando ne nasce un secondo/);
    expect(frasiPortali(confrontaPortali([riga("Beta")], sito))).toEqual(["Portali nuovi nel file: nessuno. Già nel sito, da aggiornare: 1."]);
  });
  it("gli accessi alla telematica, per chi non li gestisce, non sono «nuovi»: il file non si può salvare", () => {
    const righe = [riga("Targa Telematics"), riga("Delta")];
    const c = confrontaPortali(righe, sito, riservato);
    expect(c).toMatchObject({ riservati: ["Targa Telematics"], nuovi: ["Delta"] });
    expect(frasiPortali(c)[0]).toContain("gestisce solo il super admin");
    expect(confrontaPortali(righe, sito)).toMatchObject({ riservati: [], nuovi: ["Targa Telematics", "Delta"] });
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
