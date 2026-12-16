import { describe, expect, it } from "vitest";
import { passiNovita } from "@/content/novita";

describe("giro delle novità", () => {
  it("il super admin vede tutte le tappe delle pagine che apre", () => {
    const p = passiNovita({ nome: "Prova", superAdmin: true, pagine: new Set(["/caricamenti", "/controlli", "/controlli/totali", "/conto-economico", "/personale-fabbisogno", "/portale-amazon", "/config", "/telefoni"]), solleciti: true });
    expect(p.map((x) => x.id)).toEqual(["novita-benvenuto", "novita-preferito", "novita-harmony", "novita-fatture-giro", "novita-csv-mese", "novita-prima", "novita-decisioni", "novita-cerca", "novita-caricare", "novita-registro", "novita-numeri", "novita-controlli", "novita-soldi", "novita-persone", "novita-amazon", "novita-solleciti", "novita-config", "novita-fine"]);
    expect(p.find((x) => x.id === "novita-cerca")!.testo[0]).toMatch(/numeri delle SIM.*persone/);
  });
  it("la tappa delle panoramiche compare solo a chi le apre, subito dopo il benvenuto", () => {
    const p = passiNovita({ nome: "Prova", superAdmin: true, pagine: new Set(["/panoramica", "/portale-amazon"]), solleciti: false });
    expect(p[1].id).toBe("novita-panoramica");
    expect(passiNovita({ nome: "Prova", superAdmin: false, pagine: new Set(["/portale-amazon"]), solleciti: false }).some((x) => x.id === "novita-panoramica")).toBe(false);
  });
  it("chi non è super admin vede solo le tappe delle sue pagine, senza decisioni e persone", () => {
    const p = passiNovita({ nome: "Prova", superAdmin: false, pagine: new Set(["/portale-amazon"]), solleciti: false });
    expect(p.map((x) => x.id)).toEqual(["novita-benvenuto", "novita-preferito", "novita-harmony", "novita-fatture-giro", "novita-csv-mese", "novita-prima", "novita-cerca", "novita-numeri", "novita-amazon", "novita-fine"]);
    expect(p.find((x) => x.id === "novita-harmony")!.testo[2]).toMatch(/Quando il titolare lo accende/);
    expect(p.find((x) => x.id === "novita-cerca")!.testo[0]).not.toMatch(/persone/);
  });
  it("chi non fa il giro ma apre le Presenze vede solo la tappa del CSV del mese, senza il resto del giro", () => {
    const p = passiNovita({ nome: "Prova", superAdmin: false, pagine: new Set(["/presenze"]), solleciti: false });
    expect(p.map((x) => x.id)).toEqual(["novita-benvenuto", "novita-csv-mese", "novita-cerca", "novita-numeri", "novita-fine"]);
    expect(p[0].titolo).toMatch(/il sito è cambiato/);
  });
});
