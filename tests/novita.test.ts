import { describe, expect, it } from "vitest";
import { passiNovita } from "@/content/novita";

describe("giro delle novità", () => {
  it("il super admin vede tutte le tappe delle pagine che apre", () => {
    const p = passiNovita({ nome: "Prova", superAdmin: true, pagine: new Set(["/caricamenti", "/controlli", "/controlli/totali", "/conto-economico", "/personale-fabbisogno", "/portale-amazon", "/config", "/telefoni"]), solleciti: true });
    expect(p.map((x) => x.id)).toEqual(["novita-benvenuto", "novita-preferito", "novita-harmony", "novita-fatture-giro", "novita-csv-mese", "novita-prima", "novita-decisioni", "novita-cerca", "novita-caricare", "novita-registro", "novita-numeri", "novita-controlli", "novita-soldi", "novita-persone", "novita-amazon", "novita-solleciti", "novita-config", "novita-fine"]);
    expect(p.find((x) => x.id === "novita-cerca")!.testo[0]).toMatch(/numeri delle SIM.*persone/);
  });
  it("le tappe di oggi (panoramiche, menu, Cruscotto) stanno subito dopo il benvenuto, solo per chi vede quelle pagine", () => {
    const p = passiNovita({ nome: "Prova", superAdmin: true, pagine: new Set(["/panoramica", "/panoramica/mezzi", "/cruscotto", "/costi", "/portale-amazon"]), solleciti: false });
    expect(p.slice(0, 6).map((x) => x.id)).toEqual(["novita-benvenuto", "novita-panoramica", "novita-menu", "novita-cruscotto", "novita-oggi", "novita-preferito"]);
    expect(p.some((x) => x.id === "novita-prima")).toBe(false);
    expect(p.find((x) => x.id === "novita-menu")!.testo[0]).toMatch(/Costo per rotta/);
    // chi vede solo la panoramica dei mezzi ha la sua tappa, senza costi del personale
    const q = passiNovita({ nome: "Prova", superAdmin: false, pagine: new Set(["/panoramica/mezzi", "/costi", "/portale-amazon"]), solleciti: false });
    expect(q.slice(0, 4).map((x) => x.id)).toEqual(["novita-benvenuto", "novita-panoramica-mezzi", "novita-menu", "novita-oggi"]);
    expect(q.find((x) => x.id === "novita-menu")!.testo.join(" ")).not.toMatch(/Costo per rotta/);
    expect(passiNovita({ nome: "Prova", superAdmin: false, pagine: new Set(["/portale-amazon"]), solleciti: false }).some((x) => /panoramica|novita-menu|novita-oggi/.test(x.id))).toBe(false);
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
