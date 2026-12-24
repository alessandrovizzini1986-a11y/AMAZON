import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Una lettura non riuscita del Cruscotto è un dato che manca: null, il suo nome in testa alla pagina, e niente copia di un'ora.
 * Database e cache finti, dati inventati.
 */
const st = vi.hoisted(() => ({ rotti: new Set<string>(), letture: 0, conti: 0, v: 0, senzaVersione: false, cache: new Map<string, unknown>() }));
vi.mock("server-only", () => ({}));
vi.mock("next/cache", async () => {
  // come fa Next: dentro un'altra copia la copia non si rilegge, il conto si rifà
  const { AsyncLocalStorage } = await import("node:async_hooks");
  const dentro = new AsyncLocalStorage<boolean>();
  return {
    unstable_cache: (f: () => Promise<unknown>, chiave: string[]) => async () => {
      const k = chiave.join("|");
      if (dentro.getStore() || !st.cache.has(k)) st.cache.set(k, await dentro.run(true, f));
      return st.cache.get(k);
    },
  };
});
vi.mock("@/lib/versioneDati", () => ({ CACHE_MAX_SECONDI: 3600, versioneDati: async () => (st.senzaVersione ? "" : `v${st.v}`) }));
vi.mock("@/lib/config", () => ({ getConfigStringArray: async () => ["GLS"] }));
vi.mock("@/lib/novita", () => ({ novita: async () => [] }));
vi.mock("@/lib/db", () => {
  const righe: Record<string, () => unknown> = {
    "station.findMany": () => [{ id: "s1", code: "DER1" }, { id: "s2", code: "GLS" }],
    "vehicle.groupBy": () => { st.letture++; return [{ stationId: "s1", stato: "ATTIVO", _count: { _all: 40 } }, { stationId: "s1", stato: "SOSTITUTIVO", _count: { _all: 2 } }, { stationId: "s2", stato: "ATTIVO", _count: { _all: 9 } }]; },
    "stimaCosti.findMany": () => { st.conti++; return []; },
    "organicoPersona.findFirst": () => ({ versione: "2030-11" }),
    "organicoPersona.findMany": () => [{ station: "DER1", dataCessazione: null }, { station: "DER1", dataCessazione: new Date("2030-01-01") }],
    "stdContratto.findFirst": () => null,
  };
  const modello = (m: string) => new Proxy({}, { get: (_t, metodo: string) => async () => {
    if (st.rotti.has(`${m}.${metodo}`)) throw new Error("connessione caduta");
    return righe[`${m}.${metodo}`]?.() ?? (metodo === "findFirst" ? null : []);
  } });
  return { db: new Proxy({}, { get: (_t, m: string) => modello(m) }) };
});
import { datiCruscotto } from "@/lib/cruscotto";
import { contoUltimiMesi } from "@/lib/conto/ultimiMesi";
import { readFileSync } from "node:fs";
import { LETTURE, percheManca } from "@/domain/cruscotto";
import { MINUTI_A_META, tieniSeCompleto } from "@/lib/tieniSeCompleto";

const OGGI = "2030-12-02";
/** Le copie del Cruscotto. */
const copie = () => [...st.cache.keys()].filter((k) => k.startsWith("cruscotto|")).length;
const der1 = (c: Awaited<ReturnType<typeof datiCruscotto>>) => c.righe.find((r) => r.ds === "DER1")!;

describe("Cruscotto: una lettura non riuscita manca, non è zero", () => {
  beforeEach(() => { st.rotti.clear(); st.senzaVersione = false; st.cache.clear(); st.letture = 0; st.v++; vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date("2030-12-02T10:00:00Z")); vi.spyOn(console, "error").mockImplementation(() => {}); return () => vi.useRealTimers(); });

  it("letto tutto: gli stessi numeri di sempre, e la copia si tiene", async () => {
    const c = await datiCruscotto(OGGI);
    expect(c.falliti).toEqual([]);
    expect(der1(c).flotta).toEqual({ attivi: 40, officina: 0, sostitutivi: 2, totale: 40 });
    expect(der1(c).sic).toBe(1);
    expect(c.gls.flotta.totale).toBe(9);
    // un'altra station senza furgoni ha davvero zero furgoni
    expect(c.righe.find((r) => r.ds === "DLO4")!.flotta.totale).toBe(0);
    await datiCruscotto(OGGI);
    expect(st.letture).toBe(1);
  });

  it("mezzi non letti: furgoni «—» ovunque, il resto resta", async () => {
    for (const rotto of ["vehicle.groupBy", "station.findMany"]) {
      st.rotti = new Set([rotto]); st.v++;
      const c = await datiCruscotto(OGGI);
      expect(c.falliti).toEqual([LETTURE.furgoni]);
      for (const f of [der1(c).flotta, c.totale.flotta, c.gls.flotta]) expect(f).toEqual({ attivi: null, officina: null, sostitutivi: null, totale: null });
      expect(c.totale.furgoniLiberi).toBeNull();
      expect(der1(c).sic).toBe(1);
    }
  });

  it("organico non letto (la versione o le persone): i dipendenti mancano", async () => {
    for (const rotto of ["organicoPersona.findFirst", "organicoPersona.findMany"]) {
      st.rotti = new Set([rotto]); st.v++;
      const c = await datiCruscotto(OGGI);
      expect(c.falliti).toEqual([LETTURE.organico]);
      expect(c.totale.sic).toBeNull(); expect(der1(c).sic).toBeNull(); expect(c.versioneOrganico).toBeNull();
      expect(der1(c).flotta.totale).toBe(40);
    }
  });

  it("fatture, carburante e contabilità: mancano, e il costo non si prende da una fonte di riserva senza dirlo", async () => {
    st.rotti = new Set(["amazonInvoiceLine.groupBy"]);
    const c = await datiCruscotto(OGGI);
    expect([...c.falliti].sort()).toEqual([LETTURE.fatture, LETTURE.carburante, LETTURE.conto].sort());
    expect([c.totale.fattYtd, c.totale.fattPrec, c.totale.rotteYtd, c.totale.q8Ytd]).toEqual([null, null, null, null]);
    st.rotti = new Set(["consuntivoRiga.groupBy"]); st.v++;
    const d = await datiCruscotto(OGGI);
    expect(d.falliti).toEqual([LETTURE.conto]);
    expect(d.totale.mezziRotta).toBeNull(); expect(d.totale.persTotRotta).toBeNull();
    // le fatture dei noleggiatori non lette: niente canoni al loro posto
    st.rotti = new Set(["noleggioFatturaRiga.groupBy"]); st.v++;
    expect((await datiCruscotto(OGGI)).falliti).toEqual([LETTURE.conto]);
  });

  it("il perché di un «—»: non si legge adesso, oppure il dato non c'è", async () => {
    st.rotti = new Set(["forecastRoute.findMany"]);
    const c = await datiCruscotto(OGGI);
    expect(c.totale.rottaMax).toBeNull();
    expect(percheManca(c.falliti, "furgoniLiberi", "Serve il forecast.")).toBe("In questo momento non si legge.");
    expect(percheManca(c.falliti, "furgoniRotta", "Serve un mese completo.")).toBe("Serve un mese completo.");
    // il costo per rotta ha bisogno anche delle rotte in fattura
    for (const n of ["furgoniRotta", "carburanteRotta", "personaleRotta"] as const) expect(percheManca([LETTURE.fatture], n, "Manca.", "non letto")).toBe("non letto");
  });

  it("nel Cruscotto una tessera con «—» ha il badge «manca» e non dice che il carburante resta a carico", () => {
    const t = readFileSync("src/app/(app)/cruscotto/page.tsx", "utf8");
    expect(t).toContain('stato: t.mezziRotta === null ? "mancante"'); expect(t).toContain('stato: !t.rottaMax ? "mancante"');
    expect(t).toContain('t.carbNetto === null ? senzaCarb : t.carbNetto > 0 ? "resta a tuo carico"');
  });

  it("un risultato a metà non dura un'ora: tre minuti in memoria, poi si rilegge", async () => {
    st.rotti = new Set(["organicoPersona.findFirst"]);
    expect((await datiCruscotto(OGGI)).totale.sic).toBeNull();
    expect(copie()).toBe(0);
    st.rotti.clear();
    await datiCruscotto(OGGI);
    expect(st.letture).toBe(1); // entro i tre minuti non si rifanno tutti i conti
    vi.setSystemTime(new Date(Date.now() + MINUTI_A_META * 60_000 + 1000));
    const c = await datiCruscotto(OGGI);
    expect(c.falliti).toEqual([]); expect(c.totale.sic).toBe(1); expect(copie()).toBe(1);
  });

  it("Cruscotto e panoramiche insieme leggono il Conto economico una volta sola, con il personale dentro", async () => {
    st.conti = 0;
    const [conto] = await Promise.all([contoUltimiMesi(OGGI), datiCruscotto(OGGI)]);
    expect([conto.length, conto[0].mese, conto.at(-1)!.mese]).toEqual([12, "2030-01", "2030-12"]);
    expect(st.conti).toBe(2); // le stime del Conto economico e quelle del personale, una volta ciascuna
    await contoUltimiMesi(OGGI);
    expect(st.conti).toBe(2);
    // la panoramica passa da qui, non rifà il conto per conto suo
    const p = readFileSync("src/lib/panoramica.ts", "utf8");
    expect(p).toContain("contoUltimiMesi(oggi)"); expect(p).not.toContain("contoEconomico(");
  });

  it("anche aperte una dopo l'altra, ognuna dentro la sua copia: una lettura sola, finché i dati non cambiano o passa un'ora", async () => {
    st.conti = 0;
    const panoramica = (n: number) => tieniSeCompleto(["panoramica", String(n)], () => contoUltimiMesi(OGGI), () => true, []);
    await datiCruscotto(OGGI);
    expect(await panoramica(1)).toHaveLength(12);
    expect(st.conti).toBe(2);
    st.v++; await panoramica(2); // un file nuovo: si rilegge subito
    expect(st.conti).toBe(4);
    vi.setSystemTime(new Date(Date.now() + 3_601_000));
    await panoramica(3);
    expect(st.conti).toBe(6);
    // senza versione non si sa se i dati sono cambiati: chi arriva insieme divide la lettura, chi arriva dopo rilegge
    st.senzaVersione = true;
    await Promise.all([contoUltimiMesi(OGGI), contoUltimiMesi(OGGI)]);
    expect(st.conti).toBe(8);
    await contoUltimiMesi(OGGI);
    expect(st.conti).toBe(10);
  });

  it("una lettura del Conto economico non riuscita non resta in memoria", async () => {
    st.rotti = new Set(["consuntivoRiga.groupBy"]);
    await expect(contoUltimiMesi(OGGI)).rejects.toThrow("connessione caduta");
    st.rotti.clear();
    expect(await contoUltimiMesi(OGGI)).toHaveLength(12);
  });

  it("un errore vero (non un risultato a metà) si rilancia", async () => {
    await expect(tieniSeCompleto(["prova"], async () => { throw new Error("rotto"); }, () => true, [])).rejects.toThrow("rotto");
  });
});
