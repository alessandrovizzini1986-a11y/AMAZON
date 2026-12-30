import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { codiceSegnalibroBm, contiDi, elencoGiri, giorniDaLeggere, leggiGiro, pdaDaGiro, primoGiornoBm, totaliLive, type RichiestaBm, type RispostaBm } from "@/domain/gls/bettermile";
import { leggiGiornoBm, leggiOggiBm } from "@/app/giro-bettermile/giro";
import { fraseFine, fraseGiorno, fraseLive } from "@/app/giro-bettermile/sintesi";
import { soloPenaliGls } from "@/domain/gls/accessoPenali";

const uid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const lavoro = (i: number, tipo: string, outcome: string | null, ora: string | null, lat = 44.54321, lon = 11.36789) => ({ internalId: `j${i}`, externalId: `L1${String(100000000 + i)}`, type: tipo, businessType: i % 2 ? "PRIVATE" : "BUSINESS", outcome, latestStatusChangeTimestamp: ora, navigationAddress: { postalCode: "40013", coordinates: [{ lat, lon }] } });
const giro = (pda: number, jobs = [lavoro(1, "DELIVERY", "SUCCESS", "2026-12-15T11:44:42.507Z"), lavoro(2, "DELIVERY", "UNSUCCESSFUL", "2026-12-15T12:00:00Z"), lavoro(3, "PICKUP", "SUCCESS", "2026-12-15T13:16:53Z"), lavoro(4, "DELIVERY", null, null)]) => ({
  tourName: `E30${pda}`, jobs, closedWaypoints: [{ jobIds: ["j1", "j2"], stopTimeInSeconds: 132, closedAtTimestamp: "2026-12-15T11:44:42.507Z", address: { postalCode: "40013", coordinates: [{ lat: 44.54321, lon: 11.36789 }] } }], openWaypoints: [],
});
const stat = (tot: number, done: number, ok: number, r = 0) => [{ type: "DELIVERY", done, successful: ok, total: tot }, { type: "PICKUP", done: r, successful: r, total: r }];

describe("Bettermile: lettura", () => {
  it("E3 + palmare; gli altri depositi non si indovinano", () => { expect([pdaDaGiro("E30201"), pdaDaGiro("E3900"), pdaDaGiro("E40201"), pdaDaGiro("E30"), pdaDaGiro(null)]).toEqual([201, 900, null, null, null]); });
  it("l'elenco si trova dovunque sia; una risposta che non riconosco non è «nessun giro»", () => {
    const x = { tourNumber: "E30201", tourId: uid(1), jobStatistics: stat(70, 60, 58, 11) };
    for (const b of [[x], { tours: [x] }, { a: { b: [x] } }]) expect(elencoGiri(b)).toEqual([{ pda: 201, tourId: uid(1), conti: { consegne: { tot: 70, ok: 58, ko: 2 }, ritiri: { tot: 11, ok: 11, ko: 0 } } }]);
    expect(elencoGiri([{ tourName: "E30201", id: uid(1) }])![0].conti).toBeNull();
    expect([elencoGiri([]), elencoGiri({ tours: [] }), elencoGiri([{ altro: 1 }]), elencoGiri({ messaggio: 1 }), elencoGiri(null)]).toEqual([[], [], null, null, null]);
  });
  it("conti impossibili non si usano", () => { expect(contiDi(stat(5, 9, 3))).toBeNull(); expect(contiDi(stat(5, 3, 4))).toBeNull(); expect(contiDi([])).toBeNull(); });
  it("un giro: conti, ora di Roma, fermate; quattro decimali", () => {
    const g = leggiGiro(giro(201), 201, "2026-12-15")!;
    expect(g).toMatchObject({ consegne: { tot: 3, ok: 1, ko: 1 }, ritiri: { tot: 1, ok: 1, ko: 0 }, primo: 12 * 60 + 44, ultimo: 14 * 60 + 16 });
    expect(g.fermate[0]).toEqual([44.5432, 11.3679, "40013", 764, 132, [["L1100000001", "C", "S", "P"], ["L1100000002", "C", "N", "A"]]]);
    expect(g.fermate.flatMap((f) => f[5])).toHaveLength(4);
    expect(leggiGiro(giro(201), 202, "2026-12-15")).toBeNull(); expect(leggiGiro({ tourName: "E30201" }, 201, "2026-12-15")).toBeNull();
  });
  it("un punto fuori zona non entra nella mappa ma la spedizione conta", () => { const g = leggiGiro({ tourName: "E30201", jobs: [lavoro(1, "DELIVERY", "SUCCESS", null, 0, 0)] }, 201, "2026-12-15")!; expect([g.consegne.tot, g.fermate.length]).toEqual([1, 0]); });
  it("i palmari che non sono rotte non contano come rotte, come nel mandato", () => { expect(totaliLive([[201, 50, 40, 2, 3, 3], [770, 100, 90, 0, 0, 0], [202, 0, 0, 0, 0, 0]], [770])).toEqual({ rotte: 1, affidate: 150, consegnate: 130 }); });
});

describe("Bettermile: quali giorni", () => {
  it("un mese solo: il 30/12 si parte dal 1° dicembre", () => { expect([primoGiornoBm("2026-12-30"), primoGiornoBm("2027-03-31"), primoGiornoBm("2027-01-04")]).toEqual(["2026-12-01", "2027-03-01", "2026-12-05"]); });
  it("prima ieri, poi dal più vecchio; niente domeniche, feste e giorni già letti", () => {
    const g = giorniDaLeggere("2026-12-30", [{ giorno: "2026-12-01", attesi: 80, letti: 80, tentativi: 1 }, { giorno: "2026-12-02", attesi: 80, letti: 70, tentativi: 1 }, { giorno: "2026-12-03", attesi: 80, letti: 79, tentativi: 3 }], new Set(["2026-12-08", "2026-12-25", "2026-12-26"]));
    expect(g.slice(0, 3)).toEqual(["2026-12-29", "2026-12-02", "2026-12-04"]);
    for (const x of ["2026-12-01", "2026-12-03", "2026-12-06", "2026-12-08", "2026-12-25", "2026-12-30"]) expect(g).not.toContain(x);
    expect(giorniDaLeggere("2026-12-02", ["2026-11-03"].map((giorno) => ({ giorno, attesi: 1, letti: 1, tentativi: 1 })), new Set()).at(0)).toBe("2026-12-01");
  });
});

describe("Bettermile: la sequenza", () => {
  const portale = (f: (r: RichiestaBm) => Partial<RispostaBm>) => { const chieste: RichiestaBm[] = []; return { chieste, leggi: async (r: RichiestaBm) => { chieste.push(r); return { tipo: "risposta" as const, id: 1, status: 200, ...f(r) }; } }; };
  const tid = (r: RichiestaBm) => ("tourId" in r ? r.tourId : "");
  const elenco = [201, 202, 203].map((p, i) => ({ tourNumber: `E30${p}`, tourId: uid(i) }));
  it("oggi: una lettura sola se l'elenco ha i conti", async () => {
    const p = portale(() => ({ body: elenco.map((x) => ({ ...x, jobStatistics: stat(50, 10, 9) })) }));
    expect(await leggiOggiBm("2026-12-30", p)).toEqual({ ok: true, righe: [201, 202, 203].map((x) => [x, 50, 9, 1, 0, 0]) }); expect(p.chieste).toHaveLength(1);
  });
  it("oggi: elenco già in memoria, si passa dalle attività e si aprono i giri", async () => {
    const p = portale((r) => (r.cosa === "oggi" ? { status: 0 } : r.cosa === "giorno" ? { body: elenco } : { body: giro(201 + Number(tid(r).slice(-1))) }));
    expect(await leggiOggiBm("2026-12-15", p)).toMatchObject({ ok: true, righe: [[201, 3, 1, 1, 1, 1], [202, 3, 1, 1, 1, 1], [203, 3, 1, 1, 1, 1]] });
  });
  it("oggi: un giro che non si legge e il totale non si salva", async () => { const p = portale((r) => (r.cosa === "giro" ? { body: {} } : { body: elenco })); expect(await leggiOggiBm("2026-12-15", p)).toMatchObject({ ok: false }); });
  it("accesso scaduto: fermo; pagina muta: fermo", async () => {
    expect(await leggiOggiBm("2026-12-15", portale(() => ({ status: 401, blocco: "login" })))).toEqual({ fermo: "login" });
    expect(await leggiOggiBm("2026-12-15", portale(() => ({ status: 0 })))).toEqual({ fermo: "muta" });
  });
  it("un giorno passato: salta i giri già nel sito e salva gli altri", async () => {
    const salvati: number[] = [], p = portale((r) => (r.cosa === "giro" ? { body: giro(201 + Number(tid(r).slice(-1))) } : { body: elenco }));
    expect(await leggiGiornoBm("2026-12-15", new Set([202]), { ...p, salva: async (g) => { salvati.push(...g.map((x) => x.pda)); return { ok: true }; } })).toEqual({ giorno: "2026-12-15", stato: "letto", attesi: 3, letti: 3 });
    expect(salvati).toEqual([201, 203]);
  });
  it("portale che si ferma a metà: i giri letti si salvano; giorno cambiato dal portale: sparito", async () => {
    const salvati: number[] = [], salva = async (g: { pda: number }[]) => { salvati.push(...g.map((x) => x.pda)); return { ok: true as const }; };
    const p = portale((r) => (r.cosa !== "giro" ? { body: elenco } : tid(r) === uid(0) ? { body: giro(201) } : { status: 0 }));
    expect(await leggiGiornoBm("2026-12-15", new Set(), { ...p, salva })).toEqual({ giorno: "2026-12-15", fermo: "muta" }); expect(salvati).toEqual([201]);
    expect(await leggiGiornoBm("2026-11-30", new Set(), { ...portale(() => ({ altroGiorno: "2026-12-01" })), salva })).toEqual({ giorno: "2026-11-30", stato: "sparito" });
  });
});

describe("Bettermile: due giri insieme", () => {
  it("con insieme 2 non sono mai più di due, e i giri salvati sono tutti", async () => {
    const elenco = Array.from({ length: 25 }, (_, i) => ({ tourNumber: `E30${201 + i}`, tourId: uid(i) })), salvati: number[] = [];
    let aperte = 0, massimo = 0;
    const leggi = async (r: RichiestaBm): Promise<RispostaBm> => {
      if (r.cosa !== "giro") return { tipo: "risposta", id: 1, status: 200, body: elenco };
      massimo = Math.max(massimo, ++aperte); await new Promise((ok) => setTimeout(ok, 1)); aperte--;
      return { tipo: "risposta", id: 1, status: 200, body: giro(201 + Number(r.tourId.slice(-3))) };
    };
    expect(await leggiGiornoBm("2026-12-15", new Set([203]), { leggi, insieme: 2, salva: async (g) => { await new Promise((ok) => setTimeout(ok, 3)); salvati.push(...g.map((x) => x.pda)); return { ok: true }; } })).toEqual({ giorno: "2026-12-15", stato: "letto", attesi: 25, letti: 25 });
    expect([massimo, salvati.length, new Set(salvati).size]).toEqual([2, 24, 24]);
  });
  it("il portale non accetta altre letture: fermo e lo dice; 400 = il giorno non c'è più", async () => {
    const salva = async () => ({ ok: true as const });
    expect(await leggiGiornoBm("2026-12-15", new Set(), { leggi: async () => ({ tipo: "risposta", id: 1, status: 429, rifiuto: true }), salva })).toEqual({ giorno: "2026-12-15", fermo: "rifiuto" });
    expect(await leggiGiornoBm("2026-11-16", new Set(), { leggi: async () => ({ tipo: "risposta", id: 1, status: 400, errore: "x" }), salva })).toEqual({ giorno: "2026-11-16", stato: "sparito" });
  });
  it("l'elenco di oggi com'è scritto davvero: il palmare sta dentro le statistiche", () => { expect(elencoGiri([{ tourId: uid(1), tourStatisticEventApi: { tourNumber: "E30982", parcelStatisticApi: { done: 64, successful: 48, total: 64 } } }])).toEqual([{ pda: 982, tourId: uid(1), conti: null }]); });
});

/** Il preferito vero, eseguito in una pagina finta: `rete` risponde alle richieste, `chiedi` parla come la finestra del sito. */
function pagina(rete: (url: string, init: RequestInit) => { status: number; body: unknown }, scadeTra = 3600) {
  const codice = decodeURIComponent(codiceSegnalibroBm("https://sito.example/x").slice("javascript:".length)), gettone = (s: number) => `aa.${btoa(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + s }))}.SEGRETO`;
  const nome = "auth-prod.CognitoIdentityServiceProvider.x", richieste: { url: string; init: RequestInit }[] = [], uscite: unknown[] = [];
  let ascolta: (e: unknown) => Promise<void> = async () => {};
  const document = { cookie: `${nome}.idToken=${gettone(scadeTra)}; ${nome}.refreshToken=RINNOVO` }, location = { origin: "https://backoffice.bettermile.com", hash: "" };
  const w = { postMessage: (m: unknown, a: string) => { expect(a).toBe("https://sito.example"); uscite.push(m); } };
  const window = { open: () => w, addEventListener: (_: string, f: typeof ascolta) => { ascolta = f; } };
  const fetch = async (url: string, init: RequestInit) => { richieste.push({ url, init }); const r = rete(url, init); return { status: r.status, text: async () => (typeof r.body === "string" ? r.body : JSON.stringify(r.body)) }; };
  new Function("window", "document", "location", "fetch", "alert", codice)(window, document, location, fetch, () => {});
  const chiedi = async (m: object, origin = "https://sito.example", source: unknown = w) => { await ascolta({ origin, source, data: m }); return uscite.at(-1) as RispostaBm; };
  return { codice, richieste, uscite, chiedi, location, rinnova: () => { document.cookie = `${nome}.idToken=${gettone(3600)}`; } };
}

describe("Bettermile: il preferito", () => {
  const pieno = { ...giro(201), driver: { name: "NOME", phone: "333" }, jobs: [{ ...lavoro(1, "DELIVERY", "SUCCESS", "2026-12-15T11:44:42.507Z"), internalId: uid(9), address: { street: "VIA SEGRETA", streetNumber: "7", locality: "PAESE", postalCode: "40013", coordinates: [{ lat: 44.54321, lon: 11.36789 }] }, consigneeHint: "NOTA", outcomeMessage: "FIRMATO DA", phone: "333" }], deviceImei: "123" };
  it("solo GET ai dati di GLS; il token va nell'intestazione e non esce mai verso il sito", async () => {
    const p = pagina(() => ({ status: 200, body: pieno })), r = await p.chiedi({ tipo: "chiama", id: 1, cosa: "giro", tourId: uid(1) });
    expect(r).toMatchObject({ tipo: "risposta", id: 1, status: 200 });
    expect(p.richieste.map((x) => [x.url, x.init.method, x.init.redirect])).toEqual([[`https://bobby.gls-ecl.com/api/tours/${uid(1)}`, "GET", "error"]]);
    expect(JSON.stringify(p.richieste[0].init.headers)).toContain("SEGRETO"); expect(JSON.stringify(p.richieste)).not.toContain("RINNOVO");
    expect(JSON.stringify(p.uscite)).not.toMatch(/SEGRETO|RINNOVO|NOME|333|SEGRETA|PAESE|NOTA|FIRMATO|123"/);
    expect(leggiGiro(r.body, 201, "2026-12-15")).toMatchObject({ consegne: { tot: 1, ok: 1, ko: 0 } });
  });
  it("non risponde ad altri, e non accetta letture che non conosce", async () => {
    const p = pagina(() => ({ status: 200, body: [] }));
    await p.chiedi({ tipo: "chiama", id: 1, cosa: "giorno", giorno: "2026-12-15" }, "https://altro.example"); await p.chiedi({ tipo: "chiama", id: 1, cosa: "giorno", giorno: "2026-12-15" }, "https://sito.example", {});
    expect([p.richieste.length, p.uscite.length]).toEqual([0, 0]);
    expect(await p.chiedi({ tipo: "chiama", id: 2, cosa: "account" })).toMatchObject({ status: 0, errore: "lettura non permessa" });
    expect((await p.chiedi({ tipo: "chiama", id: 3, cosa: "giro", tourId: "../users" })).body).toBeUndefined(); expect(p.richieste).toHaveLength(0);
  });
  it("si ferma con 401, 403 e 429, e dopo non chiede più niente", async () => {
    for (const [s, atteso] of [[401, { blocco: "login" }], [403, { rifiuto: true }], [429, { rifiuto: true }]] as const) {
      const p = pagina(() => ({ status: s, body: {} }));
      expect(await p.chiedi({ tipo: "chiama", id: 1, cosa: "giorno", giorno: "2026-12-15" })).toMatchObject(atteso);
      expect(await p.chiedi({ tipo: "chiama", id: 2, cosa: "giorno", giorno: "2026-12-16" })).toMatchObject(atteso); expect(p.richieste).toHaveLength(1);
    }
  });
  it("accesso scaduto perché la pagina era ferma: apre un'altra pagina e aspetta che il portale lo rinnovi", async () => {
    const p = pagina(() => ({ status: 200, body: [] }), -10); setTimeout(p.rinnova, 100);
    expect(await p.chiedi({ tipo: "chiama", id: 1, cosa: "giorno", giorno: "2026-12-15" })).toMatchObject({ status: 200, body: [] });
    expect(p.location.hash).toMatch(/^#\/subcontractor\/gls-it\/E3\/statistics\//);
  });
  it("un giorno che non c'è più risponde 400", async () => { expect(await pagina(() => ({ status: 400, body: {} })).chiedi({ tipo: "chiama", id: 1, cosa: "giorno", giorno: "2026-11-16" })).toMatchObject({ status: 400 }); });
  it("niente archivi, niente clic, niente scritture; il token di rinnovo non si nomina", () => {
    const codice = decodeURIComponent(codiceSegnalibroBm("https://sito.example/x"));
    expect(codice).not.toMatch(/refreshToken|localStorage|sessionStorage|indexedDB|console\.|\.click\(|"(POST|PUT|DELETE|PATCH)"|\/\*|\n/); expect(codice).not.toMatch(/users|account/i);
    expect(decodeURIComponent(codiceSegnalibroBm("https://s.it", "app"))).toContain('"/giro-bettermile?app=1"');
  });
});

describe("Bettermile: accesso e parole", () => {
  it("lo fa chi carica i file di GLS, e chi segue le penali non legge la parola che non deve", () => {
    expect(soloPenaliGls("/giro-bettermile")).toBe(true);
    for (const f of ["src/app/giro-bettermile/page.tsx", "src/app/giro-bettermile/actions.ts"]) expect(readFileSync(f, "utf8"), f).toContain("requireFileGls()");
    for (const f of ["page.tsx", "GiroBettermile.tsx", "sintesi.ts", "giro.ts"]) expect(readFileSync(`src/app/giro-bettermile/${f}`, "utf8"), f).not.toMatch(/telematica|gps|posizion/i);
  });
  it("il provvisorio dice sempre che vale il mandato; con zero giri non inventa", () => {
    expect(fraseLive({ rotte: 66, affidate: 3675, consegnate: 1200, affidatePerRotta: 55.7, consegnatePct: 32.7, alle: "14:05" })).toContain("vale il mandato di domani"); expect(fraseLive(null)).toBe("Oggi: nessun giro in corso.");
  });
  it("la frase di chiusura dice cosa resta", () => {
    expect(fraseFine({ oggi: true, fermo: null, restano: 3, basta: false })).toEqual({ ok: true, testo: "Fatto. Restano 3 giorni passati da leggere: li prendo la prossima volta. Puoi chiudere." });
    expect(fraseFine({ oggi: true, fermo: "login", restano: 3, basta: false }).ok).toBe(false); expect(fraseFine({ oggi: false, fermo: null, restano: 0, basta: false }).ok).toBe(false);
    expect(fraseGiorno({ giorno: "2026-12-15", stato: "letto", attesi: 87, letti: 85 })).toContain("85 giri su 87");
  });
});
