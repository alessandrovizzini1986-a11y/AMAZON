import { beforeEach, describe, expect, it, vi } from "vitest";
import type { FileLocale } from "@/lib/presenze/riconosci";

/**
 * La sincronizzazione tra l'archivio del browser e il sito, con un sito finto: un file segnato «sostituito» e ritrascinato deve
 * tornare in vigore anche dalle pagine dei Costi (ramo `solo`), e una sincronizzazione già partita non se lo deve mangiare.
 */
type SulSito = { hash: string; nome: string; kind: string; station: string; tipo: string; mesi: string[]; tolto?: "sostituito" | "a mano" };
const mondo = vi.hoisted(() => ({
  qui: new Map<string, unknown>(), sito: new Map<string, SulSito>(), puoCaricare: true, elenchi: 0,
  /** se c'è, l'elenco del sito aspetta */ porta: null as Promise<void> | null,
}));
vi.mock("@/lib/presenze/condivisiServer", () => ({
  elencoCondivisi: async () => {
    mondo.elenchi++;
    const righe = [...mondo.sito.values()];
    if (mondo.porta) await mondo.porta;
    return {
      file: righe.filter((r) => !r.tolto).map((r) => ({ ...r, meta: {}, formato: "FILE", parti: 1, size: 1, caricatoDa: "Prova", caricatoIl: "2026-12-01T08:00:00.000Z", scadeIl: "2099-01-01T00:00:00.000Z" })),
      tolti: righe.filter((r) => r.tolto).map((r) => r.hash), puoCaricare: mondo.puoCaricare,
    };
  },
  caricaParteCondivisa: async (fd: FormData) => {
    const t = JSON.parse(String(fd.get("testata"))) as SulSito;
    const c = mondo.sito.get(t.hash);
    if (c?.tolto === "a mano" && fd.get("rimetti") !== "1") return { stato: "tolto" };
    for (const v of mondo.sito.values()) if (v.hash !== t.hash && v.station === t.station && v.tipo === t.tipo) v.tolto = "sostituito";
    mondo.sito.set(t.hash, { hash: t.hash, nome: t.nome, kind: t.kind, station: t.station, tipo: t.tipo, mesi: t.mesi });
    return { stato: "completo" };
  },
  togliCondiviso: async () => undefined,
}));
vi.mock("@/lib/presenze/archivioLocale", () => ({
  eliminaFile: async (h: string) => { mondo.qui.delete(h); },
  salvaFile: async (f: FileLocale) => { mondo.qui.set(f.hash, f); },
  tuttiIFile: async () => [...mondo.qui.values()],
}));
vi.mock("@/lib/compressione", () => ({ comprimibile: () => true, comprimi: async (b: Uint8Array) => b, decomprimi: async (b: Uint8Array) => b }));

const ieri = () => new Date(Date.now() - 864e5).toISOString();
const file = (hash: string, caricatoIl = new Date().toISOString()): FileLocale => ({ hash, nome: `${hash}.xlsx`, size: 3, kind: "TRACKING", station: "DER1", tipo: "SIC", mesi: ["2098-12"], righe: 1, caricatoIl, buffer: new Uint8Array([1, 2, 3]).buffer }) as unknown as FileLocale;
const sulSito = (hash: string, tolto?: SulSito["tolto"]): SulSito => ({ hash, nome: `${hash}.xlsx`, kind: "TRACKING", station: "DER1", tipo: "SIC", mesi: ["2098-12"], tolto });
const SOLO = { kind: "TRACKING", mesi: ["2098-12"] };
let sincronizza: typeof import("@/lib/presenze/condivisi").sincronizzaCondivisi;

beforeEach(async () => {
  vi.resetModules(); vi.stubGlobal("indexedDB", {});
  mondo.qui.clear(); mondo.sito.clear(); mondo.puoCaricare = true; mondo.elenchi = 0; mondo.porta = null;
  sincronizza = (await import("@/lib/presenze/condivisi")).sincronizzaCondivisi;
});

describe("tracking ritrascinato dalle pagine dei Costi (solo i tracking del mese)", () => {
  it("un file che il sito aveva sostituito torna in vigore, e quello che gli aveva preso il posto va via", async () => {
    mondo.sito.set("x", sulSito("x", "sostituito")); mondo.sito.set("y", sulSito("y"));
    mondo.qui.set("y", file("y", ieri())); mondo.qui.set("x", file("x"));
    const r = await sincronizza({ forza: true, solo: SOLO, appena: ["x"] });
    expect(r).toMatchObject({ caricati: 1, puoCaricare: true });
    expect(r.rifiutati).toBeUndefined();
    expect(mondo.sito.get("x")!.tolto).toBeUndefined();
    expect(r.sito.map((f) => f.hash)).toEqual(["x"]);
    expect([...mondo.qui.keys()]).toEqual(["x"]);
  });
  it("un file tolto a mano dall'ufficio non torna, e chi l'ha trascinato lo sa", async () => {
    mondo.sito.set("x", sulSito("x", "a mano")); mondo.qui.set("x", file("x"));
    const r = await sincronizza({ forza: true, solo: SOLO, appena: ["x"] });
    expect(r.rifiutati).toEqual(["x.xlsx"]);
    expect(mondo.qui.size).toBe(0);
  });
  it("con «Caricalo lo stesso» un file tolto a mano torna sul sito e resta su questo PC", async () => {
    mondo.sito.set("x", sulSito("x", "a mano")); mondo.qui.set("x", file("x")); mondo.sito.set("z", { ...sulSito("z", "a mano"), tipo: "STD" }); mondo.qui.set("z", file("z", ieri()));
    const r = await sincronizza({ forza: true, appena: ["x"], rimetti: true });
    expect(r).toMatchObject({ caricati: 1 });
    expect(r.rifiutati).toBeUndefined();
    expect(mondo.sito.get("x")!.tolto).toBeUndefined();
    expect(mondo.sito.get("z")!.tolto).toBe("a mano"); // un altro file tolto, che nessuno ha chiesto di rimettere, resta tolto
    expect([...mondo.qui.keys()]).toEqual(["x"]);
  });
  it("senza averlo appena trascinato, un file sostituito si toglie da questo PC come sempre", async () => {
    mondo.sito.set("x", sulSito("x", "sostituito")); mondo.qui.set("x", file("x", ieri()));
    const r = await sincronizza({ forza: true, solo: SOLO });
    expect(r).toMatchObject({ tolti: 1, caricati: 0 });
    expect(mondo.qui.size).toBe(0);
  });
  it("se una sincronizzazione è già in corso l'aspetta e ne fa una nuova; e quella in corso non butta il file appena arrivato", async () => {
    mondo.sito.set("x", sulSito("x", "sostituito"));
    let apri = () => {};
    mondo.porta = new Promise<void>((ok) => { apri = ok; });
    const prima = sincronizza({ solo: SOLO }); // quella che parte all'apertura della pagina
    await new Promise((r) => setTimeout(r, 5));
    mondo.qui.set("x", file("x"));
    const dopo = sincronizza({ forza: true, solo: SOLO, appena: ["x"] });
    apri(); mondo.porta = null;
    expect(await prima).toMatchObject({ caricati: 0, tolti: 0 });
    expect(await dopo).toMatchObject({ caricati: 1 });
    expect(mondo.sito.get("x")!.tolto).toBeUndefined();
    expect(mondo.qui.has("x")).toBe(true);
  });
  it("un file del sito che non si scarica si dice (nonLetti): la pagina non deve scrivere che manca", async () => {
    mondo.sito.set("y", sulSito("y"));
    vi.stubGlobal("fetch", async () => ({ ok: false, status: 500 }));
    expect(await sincronizza({ solo: SOLO })).toMatchObject({ scaricati: 0, nonLetti: true, errore: expect.stringContaining("y.xlsx") });
    vi.stubGlobal("indexedDB", undefined);
    expect((await sincronizza({ solo: SOLO })).nonLetti).toBe(true);
    vi.stubGlobal("indexedDB", {}); mondo.sito.clear();
    expect((await sincronizza({ solo: SOLO })).nonLetti).toBeUndefined();
  });
  it("due richieste senza file nuovi condividono la stessa sincronizzazione", async () => {
    await Promise.all([sincronizza({ solo: SOLO }), sincronizza({ solo: SOLO })]);
    expect(mondo.elenchi).toBe(1);
  });
  it("chi può solo guardare non manda niente, e la pagina lo sa", async () => {
    mondo.puoCaricare = false; mondo.qui.set("x", file("x"));
    const r = await sincronizza({ forza: true, solo: SOLO, appena: ["x"] });
    expect(r).toMatchObject({ caricati: 0, puoCaricare: false });
    expect(mondo.qui.has("x")).toBe(true);
  });
});
