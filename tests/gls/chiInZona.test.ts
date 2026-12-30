import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { INESPERIENZA, abilita, assegna, attesa, cambioDaGuardare, chiSaAndare, daElenchi, giornateIn, inElenchi, livello, piano, type ZonaDaCoprire } from "@/domain/gls/chiInZona";
import type { GiornataZona } from "@/domain/gls/zonaPersona";
import { frasePiano, rispostaScelte, testoPiano } from "@/app/(app)/gls/zone/chi/sintesi";

const INIZIO = "2026-01-01", giorno = (n: number) => new Date(Date.parse("2026-01-05T12:00:00Z") + n * 864e5).toISOString().slice(0, 10);
const g = (n: number, zona: string, chi: string, non: number, gruppo: GiornataZona["gruppo"] = "VAN"): GiornataZona => ({ data: giorno(n), zona, chi, gruppo, affidate: 100, non });
/** Quattro zone con il loro titolare per 40 giorni (ne riporta 10); J sa A1 (8 volte) e B1 (6); U è andato una volta sola in A1 e ha consegnato tutto. */
const mondo = () => {
  const x: GiornataZona[] = [];
  for (let d = 0; d < 40; d++) for (const z of ["A1", "B1", "C1", "D1"]) {
    const chi = z === "A1" && d >= 30 && d < 38 ? "J" : z === "B1" && d >= 20 && d < 26 ? "J" : z === "A1" && d === 39 ? "U" : `T${z}`;
    x.push(g(d, z, chi, chi === "U" ? 0 : chi === "J" ? 12 : 10));
  }
  for (let d = 0; d < 20; d++) x.push(g(d, "E1", "S", 10, "SPONDA"));
  return x;
};
const zona = (codice: string, titolare: string | null = `T${codice}`, y: Partial<ZonaDaCoprire> = {}): ZonaDaCoprire => ({ codice, pacchi: 100, gruppo: "VAN", titolare, deciso: false, ...y });
const quattro = ["A1", "B1", "C1", "D1"].map((z) => zona(z)), tutti = ["TA1", "TB1", "TC1", "TD1", "J", "U"];

describe("chi mando in quale zona", () => {
  const a = abilita(mondo(), INIZIO), dove = (p: ReturnType<typeof piano>, z: string) => p.righe.find((r) => r.zona === z)!;
  it("soglie: meno di 5 giornate non dicono niente, da 15 la conosce bene", () => {
    expect([0, 1, 4, 5, 14, 15].map(livello)).toEqual(["mai", "provato", "provato", "sa", "sa", "conosce"]);
    expect(INESPERIENZA.mai).toBeGreaterThan(INESPERIENZA.provato); expect(INESPERIENZA.provato).toBeGreaterThan(INESPERIENZA.sa); expect(INESPERIENZA.conosce).toBe(0);
  });
  it("una volta sola con il 100% non vale: non è una scelta, e il suo risultato non si mostra", () => {
    const c = chiSaAndare(a, quattro[0], tutti);
    expect(c.sanno.map((x) => x.chi)).toEqual(["TA1", "J"]); expect(c.provati).toMatchObject([{ chi: "U", giornate: 1, su100: null }]);
  });
  it("se ci sono tutti ognuno va nella sua zona; se manca il titolare va chi la sa, non chi è andato bene una volta", () => {
    const p = piano(a, quattro, tutti); expect(p.righe.every((r) => r.solito)).toBe(true); expect(p.liberi).toEqual(["J", "U"]);
    const q = piano(a, quattro, tutti.filter((x) => x !== "TA1")); expect(dove(q, "A1")).toMatchObject({ chi: "J", livello: "sa", giornate: 8 }); expect(q.righe.filter((r) => r.solito)).toHaveLength(3); expect(q.liberi).toEqual(["U"]);
  });
  it("un titolare scritto a mano non si sposta mai", () => {
    const z = [zona("A1", "J", { deciso: true }), ...quattro.slice(1)]; expect(dove(piano(a, z, tutti.filter((x) => x !== "TB1")), "A1").chi).toBe("J");
  });
  it("una sponda solo a chi l'ha già guidata: se manca resta scoperta, e si dice", () => {
    const z = [...quattro, zona("E1", "S", { gruppo: "SPONDA" })];
    expect(dove(piano(a, z, [...tutti, "S"]), "E1").chi).toBe("S");
    const p = piano(a, z, tutti); expect(dove(p, "E1").chi).toBeNull(); expect(frasePiano(p)).toEqual({ tono: "guarda", testo: "Non basta nessuno per E1: resta scoperta." });
  });
  it("più zone che autisti, nessun autista, nessun dato", () => {
    expect(piano(a, quattro, ["TA1"]).righe.filter((r) => r.chi)).toHaveLength(1); expect(piano(a, quattro, []).righe.every((r) => r.chi === null)).toBe(true); expect(piano(a, [], tutti).liberi).toEqual(tutti);
    expect(abilita([], INIZIO).giornate).toBe(0);
  });
  it("a parità di giorno: una giornata storta per tutti non conta contro chi c'era", () => {
    const m = mondo().map((x) => (x.data >= giorno(30) && x.data < giorno(38) ? { ...x, non: x.non + 30 } : x)), b = abilita(m, INIZIO);
    expect(attesa(b, "J", "A1") - attesa(b, "TA1", "A1")).toBeCloseTo(attesa(a, "J", "A1") - attesa(a, "TA1", "A1"), 1);
  });
  it("un altro meglio del titolare: solo con 10 giornate e 3 pacchi in più, mai se il titolare è deciso a mano", () => {
    const c = (chi: string, giornate: number, su100: number) => ({ chi, livello: livello(giornate), giornate, ultima: null, su100 });
    expect(cambioDaGuardare([c("TA1", 50, 85), c("J", 10, 88)], quattro[0])?.chi).toBe("J");
    for (const x of [c("J", 9, 95), c("J", 30, 87.9)]) expect(cambioDaGuardare([c("TA1", 50, 85), x], quattro[0])).toBeNull();
    expect(cambioDaGuardare([c("TA1", 50, 85), c("J", 10, 95)], { ...quattro[0], deciso: true })).toBeNull();
  });
  it("la scelta è la migliore di tutte (contro la prova di ogni combinazione)", () => {
    let s = 7; const caso = () => (s = (s * 16807) % 2147483647) / 2147483647;
    const prova = (m: number[][], i = 0, usate = new Set<number>()): number => (i === m.length ? 0 : Math.min(...m[i].map((c, j) => (usate.has(j) ? Infinity : c + prova(m, i + 1, new Set([...usate, j]))))));
    for (let k = 0; k < 40; k++) { const m = Array.from({ length: 4 }, () => Array.from({ length: 6 }, () => Math.round(caso() * 100) - 20)), r = assegna(m); expect(new Set(r).size).toBe(4); expect(r.reduce((t, j, i) => t + m[i][j], 0)).toBe(prova(m)); }
  });
  it("gli elenchi per il browser ridanno gli stessi numeri", () => {
    const b = daElenchi(JSON.parse(JSON.stringify(inElenchi(a)))); expect(attesa(b, "J", "A1")).toBe(attesa(a, "J", "A1")); expect(giornateIn(b, "TA1", "A1")).toBe(31); expect(piano(b, quattro, tutti)).toEqual(piano(a, quattro, tutti));
  });
  it("frasi, e il testo da mandare: solo nomi e zone, mai numeri sulle persone", () => {
    expect(rispostaScelte([{ sanno: [] }, { sanno: [1, 2] }, { sanno: [1] }, { sanno: [1, 2] }] as never).testo).toBe("Non sempre. In 2 zone su 4 c'è già chi può sostituire; in 1 zona ci sa andare una persona sola, in 1 zona nessuno.");
    const p = piano(a, quattro, tutti.filter((x) => x !== "TA1")), t = testoPiano(p, quattro.map((z) => ({ ...z, nome: null, abituale: true })), (k) => `Nome ${k}`, "oggi");
    expect(t).toContain("A1: Nome J"); expect(t).not.toMatch(/giornat|su 100|%/);
  });
  it("accesso, nota d'uso, niente parole vietate a chi segue le penali", () => {
    const l = (f: string) => readFileSync(`src/app/(app)/gls/zone/chi/${f}`, "utf8"), pagina = l("page.tsx");
    expect(pagina).toMatch(/await requirePenaliGls\(\)/); expect(pagina.match(/NOTA_USO/g)!.length).toBeGreaterThanOrEqual(4);
    for (const f of ["page.tsx", "Piano.tsx", "Griglia.tsx", "sintesi.ts"]) expect(l(f), f).not.toMatch(/telematica|GPS|malatt|colpa|contesta|sanzion/i);
  });
});
