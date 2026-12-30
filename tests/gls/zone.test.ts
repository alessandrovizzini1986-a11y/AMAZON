import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { SOGLIE, chiNelleZone, codiciZona, nomeZonaPulito, ruoliPersone, zonaDaIndirizzo, type UscitaZona } from "@/domain/gls/zone";
import { localitaDi, nomeDaRitiri } from "@/domain/gls/localita";
import { NOTA_USO, rispostaZona, rispostaZone } from "@/app/(app)/gls/zone/sintesi";

const g = (n: number) => `2031-03-${String(n).padStart(2, "0")}`;
/** `n` giorni dal giorno `da`, nella zona `z`. */
const giri = (chi: string | null, z: string[], da: number, n: number, pda = 200): UscitaZona[] => Array.from({ length: n }, (_, i) => ({ data: g(da + i), pda, chi, zone: z }));
const ruoli = (u: UscitaZona[], decisi: [string, boolean][] = []) => ruoliPersone(u, chiNelleZone(u, SOGLIE, new Map()), SOGLIE, new Map(decisi));

describe("zone di GLS", () => {
  it("il codice: una lettera e un numero; due zone nella stessa cella; le parole non sono zone", () => {
    expect(codiciZona("B6")).toEqual(["B6"]); expect(codiciZona(" .c7 ")).toEqual(["C7"]); expect(codiciZona("C1\\B6")).toEqual(["B6", "C1"]);
    for (const x of ["VOLUME", "VOL", "RITIRI", "AFFIANCAMENTO", "984", "REC.CHIAV", "", null]) expect(codiciZona(x), String(x)).toEqual([]);
    expect(zonaDaIndirizzo("b6")).toBe("B6"); expect(zonaDaIndirizzo("B6/C1")).toBeNull(); expect(zonaDaIndirizzo("../users")).toBeNull();
  });
  it("titolare: metà dei giorni e almeno dieci; il sostituto è il secondo, se ci va abbastanza", () => {
    const [z] = chiNelleZone([...giri("SIC:1", ["B6"], 1, 12), ...giri("SIC:2", ["B6"], 13, 4), ...giri(null, ["B6"], 17, 4)], SOGLIE, new Map());
    expect(z).toMatchObject({ codice: "B6", giorni: 20, titolare: { chi: "SIC:1", fonte: "calcolato" }, sostituto: "SIC:2" });
    expect(z.presenze[0]).toMatchObject({ giorni: 12, quota: 0.6, ultima: g(12) });
    // un giorno senza nome conta tra quelli della zona: con uno in più di altri si scende sotto la metà
    expect(chiNelleZone([...giri("SIC:1", ["B6"], 1, 12), ...giri(null, ["B6"], 13, 13)], SOGLIE, new Map())[0].titolare).toBeNull();
    expect(chiNelleZone(giri("SIC:1", ["B6"], 1, 9), SOGLIE, new Map())[0].titolare).toBeNull();
  });
  it("lo stesso giorno con due palmari conta una volta", () => {
    const [z] = chiNelleZone([...giri("SIC:1", ["B6"], 1, 10, 200), ...giri("SIC:1", ["B6"], 1, 10, 201)], SOGLIE, new Map());
    expect(z.giorni).toBe(10); expect(z.presenze[0].giorni).toBe(10);
  });
  it("quello che ha scritto una persona vince, anche «nessuno»", () => {
    const u = [...giri("SIC:1", ["B6"], 1, 12), ...giri("SIC:2", ["B6"], 13, 3)];
    expect(chiNelleZone(u, SOGLIE, new Map([["B6", "SIC:2"]]))[0]).toMatchObject({ titolare: { chi: "SIC:2", fonte: "deciso" }, sostituto: "SIC:1" });
    expect(chiNelleZone(u, SOGLIE, new Map([["B6", "-"]]))[0]).toMatchObject({ titolare: null, decisoNessuno: true });
  });
  it("jolly: almeno quattro zone e in nessuna più del 40% dei suoi giorni; con poche giornate non si dice", () => {
    const jolly = ["A1", "B1", "C1", "D1"].flatMap((z, i) => giri("SIC:9", [z], 1 + i * 4, 4));
    expect(ruoli(jolly)[0]).toMatchObject({ ruolo: "jolly", giornate: 16, fonte: "calcolato" });
    expect(ruoli(jolly.slice(0, 8))[0].ruolo).toBe("nuovo");
    expect(ruoli([...giri("SIC:9", ["A1"], 1, 9), ...["B1", "C1", "D1"].flatMap((z, i) => giri("SIC:9", [z], 10 + i * 2, 2)), ...giri("SIC:8", ["A1"], 10, 12)]).find((p) => p.chi === "SIC:9")!.ruolo).toBe("poche");
    expect(ruoli(giri("SIC:7", [], 1, 12))[0].ruolo).toBe("senzaZona");
    expect(ruoli(jolly, [["SIC:9", false]])[0]).toMatchObject({ ruolo: "poche", fonte: "deciso" });
    expect(ruoli(giri("SIC:1", ["B6"], 1, 12), [["SIC:1", true]])[0]).toMatchObject({ ruolo: "jolly", titolareDi: ["B6"] });
  });
  it("il nome della zona viene dai ritiri; quello che non è in elenco non si salva", () => {
    expect(localitaDi(" castel maggio ")).toBe("Castel Maggiore"); expect(localitaDi("ROMA")).toBeNull(); expect(localitaDi("ROSSI MARIO")).toBeNull(); expect(localitaDi("constructor")).toBeNull();
    expect(nomeDaRitiri({ Funo: 61, Argelato: 21, Bentivoglio: 8 })).toBe("Funo"); expect(nomeDaRitiri({ Villanova: 57, Castenaso: 41 })).toBe("Villanova e Castenaso");
    expect(nomeDaRitiri({ Funo: 9 })).toBeNull(); expect(nomeDaRitiri({ Funo: 10, Bologna: 10, Cadriano: 10 })).toBeNull(); expect(nomeDaRitiri({})).toBeNull();
    expect(nomeZonaPulito("  Fiera   nord ")).toBe("Fiera nord"); expect(nomeZonaPulito("   ")).toBeNull();
  });
  it("le frasi: si risponde solo sulle zone uscite abbastanza", () => {
    const z = (codice: string, giorni: number, t: boolean) => ({ codice, giorni, titolare: t ? { chi: "SIC:1", fonte: "calcolato" } : null }) as never;
    expect(rispostaZone({ zone: [z("A1", 20, true), z("B1", 3, false)] }).testo).toBe("Sì, l'unica zona uscita ha un titolare.");
    expect(rispostaZone({ zone: [z("A1", 20, true), z("A2", 20, true), z("A3", 20, true), z("B1", 20, false)] })).toEqual({ tono: "guarda", testo: "Quasi. 3 zone su 4 hanno un titolare. Ne manca una: B1." });
    expect(rispostaZone({ zone: [z("B1", 3, false)] }).tono).toBe("neutro");
    const n = (k: string) => (k === "SIC:1" ? "Anna Prova" : "Ugo Finto");
    expect(rispostaZona(chiNelleZone([...giri("SIC:1", ["B6"], 1, 12), ...giri("SIC:2", ["B6"], 13, 4)], SOGLIE, new Map())[0], n)).toBe("Anna Prova: 12 giorni su 16. Quando manca, di solito ci va Ugo Finto.");
    expect(rispostaZona(chiNelleZone(giri("SIC:1", ["B6"], 1, 3), SOGLIE, new Map())[0], n)).toBe("Non lo so ancora: la zona è uscita solo 3 giorni.");
  });
  it("pagine e azioni si controllano da sé; niente telematica né originali; l'uso è scritto anche negli Excel", () => {
    const l = (f: string) => readFileSync(`src/app/(app)/gls/zone/${f}`, "utf8");
    for (const f of ["page.tsx", "[z]/page.tsx"]) { expect(l(f)).toMatch(/await requirePenaliGls\(\)/); expect(l(f).match(/\{NOTA_USO\}/g)!.length).toBeGreaterThanOrEqual(2); }
    expect(l("actions.ts").split("export async function ").slice(1).every((a) => a.includes("await requirePenaliGls()"))).toBe(true);
    for (const f of ["page.tsx", "[z]/page.tsx", "sintesi.ts", "Correggi.tsx", "ZonaPersona.tsx", "MappaZone.tsx", "mappa.ts"]) expect(l(f), f).not.toMatch(/telematica|satellit|gps/i);
    expect(NOTA_USO).toMatch(/non a fare contestazioni/);
  });
});
