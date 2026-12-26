import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
vi.mock("@/lib/auth", () => ({ requireUser: async () => null }));
vi.mock("@/app/(app)/fatture-amazon/Tabs", () => ({ Tabs: () => null }));
import { schedeAmazon } from "@/app/(app)/schedeAmazon";
import { SCHEDE_FORECAST } from "@/app/(app)/fatture-amazon/forecast/SchedeForecast";
import { GRUPPI, SOLO_SUPER } from "@/components/navModel";
import { righeSchede, schedaAccesa } from "@/domain/schede";

const TITOLARE = { role: "ADMIN" as const, nascosti: [], fuoriMenu: ["/dashboard"] };
const GIRO = ["/portale-amazon", "/incentivi-peak", "/qualita-amazon", "/caricamenti"];
const nomi = (l: { label: string }[]) => l.map((s) => s.label);
const righe = (u: Parameters<typeof schedeAmazon>[0], p: string) => { const r = righeSchede(p, schedeAmazon(u)); return [nomi(r.sopra), nomi(r.sotto)]; };

const RIGA = ["Rotte previste", "Rotte fatte", "Fatture", "Fatturato", "Premi di Natale", "Come ci giudica", "Costo di un pacco", "Documenti da mandare"];
const FATTURE = ["Fatture", "Importa PDF", "Registro", "Controllo con il tuo file"];
const FATTURATO = ["Fatturato", "Da contestare", "Tagli della mattina", "Tariffe", "Rimborsi"];

describe("schede di Amazon", () => {
  it("il titolare ha la stessa riga ovunque e la seconda solo in fatture, fatturato e costo per pacco", () => {
    for (const p of ["/portale-amazon", "/portale-amazon/telefono", "/fatture-amazon/forecast", "/fatture-amazon/forecast/storico", "/incentivi-peak", "/qualita-amazon", "/compliance", "/compliance/riga/abc"]) expect(righe(TITOLARE, p), p).toEqual([RIGA, []]);
    for (const p of ["/fatture-amazon", "/fatture-amazon/importa", "/fatture-amazon/registro", "/fatture-amazon/registro/INV-1", "/fatture-amazon/allinea"]) expect(righe(TITOLARE, p), p).toEqual([RIGA, FATTURE]);
    for (const p of ["/fatture-amazon/fatturato", "/fatture-amazon/contestare", "/fatture-amazon/tagli", "/fatture-amazon/tariffe", "/fatture-amazon/rimborsi", "/fatture-amazon/rimborsi/consuntivo"]) expect(righe(TITOLARE, p), p).toEqual([RIGA, FATTURATO]);
    for (const p of ["/costo-pacco", "/costo-pacco/driver", "/costo-pacco/qualita"]) expect(righe(TITOLARE, p), p).toEqual([RIGA, ["Costo di un pacco", "Autisti", "Autisti da collegare", "Dati di Amazon: manca qualcosa?"]]);
  });

  it("su ogni pagina è accesa una scheda sola per riga", () => {
    const schede = schedeAmazon(TITOLARE);
    for (const p of schede.flatMap((s) => [s.href, ...(s.sotto ?? []).map((x) => x.href)])) {
      const accese = schede.filter((s) => schedaAccesa(p, s));
      expect(accese, p).toHaveLength(1);
      if (accese[0].sotto) expect(accese[0].sotto.filter((s) => schedaAccesa(p, s)), p).toHaveLength(1);
    }
    expect(schede.find((s) => schedaAccesa("/fatture-amazon/forecast/storico", s))?.label).toBe("Rotte previste");
  });

  it("nessuna pagina che prima aveva una scheda resta senza, e ogni voce del gruppo c'è", () => {
    const tutte = schedeAmazon(TITOLARE).flatMap((s) => [s.href, ...(s.sotto ?? []).map((x) => x.href)]);
    const prima = ["", "/importa", "/registro", "/allinea", "/fatturato", "/contestare", "/tagli", "/tariffe", "/rimborsi", "/forecast"].map((x) => `/fatture-amazon${x}`);
    for (const h of [...prima, "/portale-amazon", "/costo-pacco/driver", "/costo-pacco/collegamento", "/costo-pacco/qualita", ...GRUPPI.find((g) => g.id === "amazon")!.voci.map((v) => v.href)]) expect(tutte).toContain(h);
    // lo storico è nella riga di schede delle Rotte previste, in tutte e due le pagine
    const f = "src/app/(app)/fatture-amazon/forecast/";
    expect(readFileSync(`${f}SchedeForecast.tsx`, "utf8")).toContain('"/fatture-amazon/forecast/storico"');
    expect(readFileSync(`${f}page.tsx`, "utf8")).toContain("<SchedeForecast");
    expect(readFileSync(`${f}storico/page.tsx`, "utf8")).toContain("<SchedeForecast");
    expect(SCHEDE_FORECAST.map(([id]) => id)).toEqual(["previsione", "confronto", "tariffe", "file"]);
  });

  it("chi non fa il giro e non è il titolare non vede le pagine che non apre", () => {
    const u = { role: "ADMIN" as const, nascosti: SOLO_SUPER, fuoriMenu: GIRO };
    expect(righe(u, "/costo-pacco")).toEqual([["Rotte previste", "Fatture", "Fatturato", "Costo di un pacco", "Documenti da mandare"], ["Costo di un pacco", "Dati di Amazon: manca qualcosa?"]]);
  });

  it("lo stagista dei controlli: le fatture senza il fatturato", () => {
    expect(righe({ role: "CONTROLLO", nascosti: SOLO_SUPER, fuoriMenu: [] }, "/fatture-amazon/importa")).toEqual([["Fatture", "Costo di un pacco"], ["Fatture", "Importa PDF", "Registro"]]);
  });

  it("chi di Amazon vede una voce sola tiene la riga che ha oggi", () => {
    expect(righe({ role: "RESP_MEZZI", nascosti: SOLO_SUPER, fuoriMenu: [] }, "/fatture-amazon/fatturato")).toEqual([[], [...FATTURATO, "Gasolio: spesa e rimborso"]]);
    // chi ha il solo ruolo Compliance apre i documenti e basta: nessuna riga
    expect(righe({ role: "COMPLIANCE", nascosti: SOLO_SUPER, fuoriMenu: [] }, "/compliance")).toEqual([[], []]);
    expect(schedeAmazon({ role: "DRIVER" })).toEqual([]);
    expect(schedeAmazon({ role: "OPERATIONS", nascosti: [] })).toEqual([]);
  });

  it("una voce nascosta sparisce con le sue pagine; se le sue pagine restano aperte, la scheda porta alla prima", () => {
    const senza = (h: string[]) => schedeAmazon({ role: "ADMIN", nascosti: h });
    expect(nomi(senza(["/costo-pacco"]))).toEqual(RIGA.filter((x) => x !== "Costo di un pacco"));
    expect(nomi(senza(["/fatture-amazon"]))).toEqual(RIGA.filter((x) => x !== "Fatture"));
    expect(nomi(senza(["/fatture-amazon"]).find((s) => s.label === "Fatturato")!.sotto!)).toEqual(["Fatturato", "Rimborsi"]);
    expect(senza(["/fatture-amazon/fatturato"]).find((s) => s.sotto?.some((x) => x.label === "Rimborsi"))).toMatchObject({ href: "/fatture-amazon/contestare", label: "Da contestare" });
  });

  it("la riga la mette il layout di ogni cartella del gruppo", () => {
    for (const v of GRUPPI.find((g) => g.id === "amazon")!.voci) {
      const f = `src/app/(app)/${v.href.split("/")[1]}/layout.tsx`;
      expect(existsSync(f) && readFileSync(f, "utf8").includes("<SchedeAmazon />"), f).toBe(true);
    }
  });
});
