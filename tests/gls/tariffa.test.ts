import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { GRUPPI, SOLO_SUPER, bloccato } from "@/components/navModel";
import { MAX_FILE, erroreFile, erroreNota, haStatoParco, numeriDa, numeriLetti, numeriScritti, ordinaFile, pesoScritto, type RigaFile } from "@/domain/gls/tariffa";

const f = (id: string, nome: string, giorno: number, x: Partial<RigaFile> = {}): RigaFile => ({ id, nome, categoria: "CONSEGNA", nota: "", dimensione: 1000, caricatoIl: new Date(Date.UTC(2026, 0, giorno)), caricatoDa: "Prova", sostituitoIl: null, toltoIl: null, ...x });
const leggi = (p: string) => readFileSync(p, "utf8");

describe("Tariffa GLS", () => {
  it("la vede solo il titolare: menu, indirizzo, pagina, azioni e scarico", () => {
    expect(GRUPPI.find((g) => g.id === "gls")!.voci.map((v) => v.href)).toContain("/gls/tariffa");
    expect(SOLO_SUPER).toContain("/gls/tariffa");
    expect(bloccato("/gls/tariffa", SOLO_SUPER)).toBe(true);
    expect(leggi("src/app/(app)/gls/tariffa/page.tsx")).toContain("await requireSuperAdmin()");
    expect(leggi("src/app/api/gls/tariffa/[id]/route.ts")).toContain("await requireSuperAdmin()");
    const azioni = leggi("src/app/(app)/gls/tariffa/actions.ts").split("export async function ").slice(1);
    expect(azioni.length).toBeGreaterThanOrEqual(6);
    for (const a of azioni) expect(a.split("\n")[1], a.slice(0, 40)).toContain("await requireSuperAdmin()");
  });
  it("lo stesso nome è una versione nuova, e quella di prima resta sotto", () => {
    const r = ordinaFile([f("1", "Offerta.xlsx", 1, { sostituitoIl: new Date() }), f("2", "offerta.xlsx", 2), f("3", "Dati.csv", 1, { categoria: "PARTENZA" }), f("4", "Vecchio.pdf", 1, { toltoIl: new Date() })]);
    expect(r.gruppi[0].file.map((x) => [x.id, x.prima.map((p) => p.id)])).toEqual([["2", ["1"]]]);
    expect(r.gruppi[1].file.map((x) => x.id)).toEqual(["3"]);
    expect(r.tolti.map((x) => x.id)).toEqual(["4"]);
  });
  it("tolta l'ultima versione, quelle di prima non spariscono", () => {
    const r = ordinaFile([f("1", "Offerta.xlsx", 1, { sostituitoIl: new Date() }), f("2", "Offerta.xlsx", 2, { toltoIl: new Date() })]);
    expect(r.gruppi.flatMap((g) => g.file)).toEqual([]);
    expect(r.tolti.map((x) => x.id)).toEqual(["2", "1"]);
  });
  it("una categoria sconosciuta finisce tra i documenti, non si perde", () => { expect(ordinaFile([f("1", "a.pdf", 1, { categoria: "ALTRO" })]).gruppi[2].file).toHaveLength(1); });
  it("quali file si tengono", () => {
    expect(erroreFile("offerta.XLSX", 10)).toBeNull();
    for (const [n, b] of [["programma.exe", 10], ["senza", 10], ["a.pdf", 0], ["a.pdf", MAX_FILE + 1]] as const) expect(erroreFile(n, b), n).toBeTruthy();
  });
  it("lo Stato parco si riconosce dai fogli o dentro uno zip", () => {
    expect(haStatoParco(["Stato parco", "Altro"])).toBe(true);
    expect(haStatoParco([], ["cartella/GLS-Stato parco auto.xlsx"])).toBe(true);
    expect(haStatoParco(["OFFERTA", "PIANO"], ["xl/workbook.xml"])).toBe(false);
  });
  it("i numeri in testa si scrivono e si rileggono uguali", () => {
    const xs = [{ nome: "Prezzo di prova", valore: "1,23 €", sotto: "inventato" }, { nome: "Rotte", valore: "10", sotto: "" }];
    expect(numeriLetti(numeriScritti(xs))).toEqual(xs);
    expect(numeriDa({ a: 1 })).toEqual([]);
    expect(numeriLetti("solo un nome\n| 3 |\n")).toEqual([]);
  });
  it("appunti e pesi", () => {
    expect(erroreNota("", "x")).toBeTruthy(); expect(erroreNota("a", " ")).toBeTruthy(); expect(erroreNota("a", "b")).toBeNull();
    expect(pesoScritto(1_234_567)).toBe("1,2 MB"); expect(pesoScritto(300)).toBe("1 kB");
  });
});
