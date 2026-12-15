import { describe, expect, it } from "vitest";
import { passiNovita } from "@/content/novita";

describe("giro delle novità", () => {
  it("il super admin vede tutte le tappe delle pagine che apre", () => {
    const p = passiNovita({ nome: "Prova", superAdmin: true, pagine: new Set(["/caricamenti", "/controlli", "/controlli/totali", "/conto-economico", "/personale-fabbisogno", "/portale-amazon", "/config", "/telefoni"]), solleciti: true });
    expect(p.map((x) => x.id)).toEqual(["novita-benvenuto", "novita-decisioni", "novita-cerca", "novita-caricare", "novita-registro", "novita-numeri", "novita-controlli", "novita-soldi", "novita-persone", "novita-amazon", "novita-solleciti", "novita-config", "novita-fine"]);
    expect(p.find((x) => x.id === "novita-cerca")!.testo[0]).toMatch(/numeri delle SIM.*persone/);
  });
  it("chi non è super admin vede solo le tappe delle sue pagine, senza decisioni e persone", () => {
    const p = passiNovita({ nome: "Prova", superAdmin: false, pagine: new Set(["/portale-amazon"]), solleciti: false });
    expect(p.map((x) => x.id)).toEqual(["novita-benvenuto", "novita-cerca", "novita-numeri", "novita-amazon", "novita-fine"]);
    expect(p.find((x) => x.id === "novita-cerca")!.testo[0]).not.toMatch(/persone/);
  });
});
