import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";

/** Difetti trovati per strada (ordine del sito, pacchetto 19). Dati inventati. */
type Reg = { fonte: string; stazione: string; periodo: string; esito: string; errore: string | null; aggiornatoIl: Date };
const st = vi.hoisted(() => ({ reg: [] as Reg[], imp: [] as { stazione: string; settimana: string; _max: { estrattoIl: Date } }[] }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/config", () => ({ getConfigRaw: async () => "attivo" }));
vi.mock("@/lib/db", () => ({ db: {
  harmonyImport: { groupBy: async () => st.imp },
  harmonyGiorno: { findMany: async () => [] },
  portaleSyncPeriodo: { findMany: async ({ where: w }: { where: { fonte: string; esito: { in: string[] }; errore?: null } }) => st.reg.filter((r) => r.fonte === w.fonte && w.esito.in.includes(r.esito) && (!("errore" in w) || r.errore === null)) },
} }));
import { settimaneHarmonyNelSito } from "@/lib/portale-sync/harmony";
import { settimanaChiusa, settimaneDaLeggere } from "@/domain/harmonyGiro";
import { payrollConservato } from "@/app/(app)/costi/gls/sintesi";
import { righeRecapExcel, type NonLette } from "@/app/(app)/fatture-amazon/rimborsi/sintesi";
import type { RecapVoce } from "@/domain/fatture/rimborsi";
import { fontiDaTesto } from "@/domain/fonti";

describe("Harmony nel giro: una rilettura fallita non è una lettura", () => {
  // settimana del 6/12/2026: si chiude con un file estratto dal 15/12 in poi. Oggi è mercoledì 16
  const oggi = "2026-12-16", domenica = "2026-12-06", lunedi = new Date("2026-12-14T13:00:00Z"), mercoledi = new Date("2026-12-16T13:00:00Z");
  const riga = (x: Partial<Reg> = {}): Reg => ({ fonte: "harmony", stazione: "DER1", periodo: domenica, esito: "ok", errore: null, aggiornatoIl: mercoledi, ...x });
  const trova = async () => (await settimaneHarmonyNelSito(oggi)).find((s) => s.stazione === "DER1" && s.domenica === domenica);
  const daLeggere = async () => settimaneDaLeggere(oggi, ["DER1"], await settimaneHarmonyNelSito(oggi), "attivo").letture.map((l) => l.domenica);
  beforeEach(() => { st.reg = []; st.imp = []; });
  it("letta bene lunedì, fallita mercoledì: resta letta lunedì, non è chiusa e il giro la richiede", async () => {
    st.imp = [{ stazione: "DER1", settimana: domenica, _max: { estrattoIl: lunedi } }];
    st.reg = [riga({ errore: "HTTP 500" })];
    const s = await trova();
    expect(s?.lettaIl).toBe(lunedi.toISOString()); expect(s?.lettaOggi).toBeUndefined();
    expect(settimanaChiusa(s)).toBe(false);
    expect(await daLeggere()).toContain(domenica);
  });
  it("una station senza rotte (file vuoto) con la rilettura fallita si richiede", async () => {
    st.reg = [riga({ esito: "vuoto", errore: "HTTP 500" })];
    expect(settimanaChiusa(await trova())).toBe(false);
    expect(await daLeggere()).toContain(domenica);
  });
  it("la rilettura andata bene conta come prima", async () => {
    st.reg = [riga()];
    const s = await trova();
    expect(s?.lettaOggi).toBe(true); expect(settimanaChiusa(s)).toBe(true);
    expect(await daLeggere()).not.toContain(domenica);
  });
});

describe("Costi GLS: il payroll è del mese che si guarda", () => {
  it("quello conservato per il mese, o niente", () => {
    expect(payrollConservato({ righe: [{ importo: 10 }], dipendenti: 1 })).toEqual({ nome: "già conservato nel sito", righe: [{ importo: 10 }], dipendenti: 1 });
    expect(payrollConservato(null)).toBeNull();
  });
  it("cambiando mese si riparte da lì, senza ricaricare la pagina", () => {
    const t = readFileSync("src/app/(app)/costi/gls/GlsClient.tsx", "utf8");
    const i = t.indexOf("if (meseDi.current === p.mese) return;");
    expect(i).toBeGreaterThan(0);
    expect(t.slice(i, t.indexOf("}, [p.mese]);", i))).toContain("setPay(payrollConservato(p.payrollSalvato))");
  });
});

describe("Rimborsi: l'Excel non scrive zeri al posto di un dato non letto", () => {
  const cella = (costo: number | null, rimborsato: number) => ({ costo, rimborsato, differenza: costo === null ? null : rimborsato - costo, fatture: ["INV-1"], righe: 1 });
  const voce = (v: RecapVoce["voce"]): RecapVoce => ({ voce: v, mese: "2026-10", perDs: { AA1: cella(0, 0) }, totale: cella(0, 0), notaCosto: "nota" }) as unknown as RecapVoce;
  const mese = (nonLette: NonLette) => ({ mese: "2026-10", recap: [voce("PEDAGGI"), voce("PARCHEGGI")], nonLette });
  it("la voce non letta ha le celle vuote e dice perché; le altre restano com'erano", () => {
    const { righe, avviso } = righeRecapExcel([mese({ PEDAGGI: "le elaborazioni del Telepass" })]);
    expect(righe[0].slice(3, 7)).toEqual([null, null, null, null]);
    expect(righe[0][7]).toBe("Manca: non sono riuscito a leggere le elaborazioni del Telepass");
    expect(righe[1].slice(3)).toEqual([0, 0, 0, "INV-1", "nota"]);
    expect(avviso).toBe("Attenzione: non sono riuscito a leggere le elaborazioni del Telepass. Le celle vuote mancano, non sono zero: riscarica il file tra poco.");
  });
  it("letto tutto: nessun avviso", () => {
    expect(righeRecapExcel([mese({})]).avviso).toBeNull();
  });
});

describe("nomi delle pagine e collegamenti", () => {
  it("«Organico e somministrati» è un posto solo", () => {
    expect(fontiDaTesto("l'organico e il file dell'agenzia (Query STD-SL)")).toEqual([{ href: "/personale-buste?scheda=organico#std", nome: "Organico e somministrati" }]);
    expect(fontiDaTesto("l'organico")).toEqual([{ href: "/personale-buste?scheda=organico", nome: "Organico e somministrati" }]);
  });
  it("il numero dei dipendenti del Cruscotto apre solo chi è in forza", () => {
    const t = readFileSync("src/app/(app)/cruscotto/page.tsx", "utf8");
    expect(t).toContain('filtro: "forza"'); expect(t).toContain("href={hrefSic(r.ds)}");
  });
  it("l'Excel delle assenze parla come la pagina", () => {
    const t = readFileSync("src/app/api/personale/assenze/route.ts", "utf8");
    expect(t).not.toMatch(/"Network"|(nel|al|del|il) network/);
  });
});
