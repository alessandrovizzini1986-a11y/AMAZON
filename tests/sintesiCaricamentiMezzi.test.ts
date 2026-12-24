import { describe, expect, it } from "vitest";
import type { Cella, RigaRegistro, StatoCella } from "@/domain/completezza";
import { mancantiNelMese, sintesiFile, sintesiRegistro, statoDi, statoFile } from "@/app/(app)/caricamenti/sintesi";
import { giornoUltimaLista } from "@/domain/flotta/ultimaLista";
import { ancoraSeQui, quando, scadenzeElenco, type MezzoConDate } from "@/app/(app)/vehicles/sintesi";

// dati inventati: nessuna station, targa o data vera
const cella = (stato: StatoCella): Cella => ({ stato, finoAl: null, scadenza: "2026-12-05", nota: "" });
const riga = (dominio: RigaRegistro["dominio"], station: string, nov: StatoCella, dic: StatoCella): RigaRegistro =>
  ({ dominio, station, celle: { "2026-11": cella(nov), "2026-12": cella(dic) }, mancaDal: nov === "mancante" ? "2026-11" : dic === "mancante" ? "2026-12" : null, mai: false });

describe("sintesi di Archivio → Caricamenti (titolare 18/12/2026: prima la sintesi)", () => {
  const righe = [
    riga("presenze-sic", "AAA1", "ok", "utile"),
    riga("presenze-sic", "BBB2", "mancante", "atteso"),
    riga("buste-sic", "AAA1", "ok", "atteso"),
    riga("fatturato", "AAA1", "ok", "parziale"),
    riga("carburante", "AAA1", "ok", "mancante"),
    riga("carburante", "BBB2", "ok", "ok"),
  ];
  it("conta le righe del registro: punti ciechi, in regola, attese e utili nel mese in corso", () => {
    const s = sintesiRegistro(righe, "2026-12");
    expect(s).toMatchObject({ righe: 6, ciechi: 2, inRegola: 4, attesi: 3, utili: 1 });
    // i dati con un punto cieco, con il nome del registro e nel suo ordine (prima le presenze, poi il carburante)
    expect(s.datiCiechi).toEqual(["Presenze SIC (tracking)", "Carburante Q8"]);
  });
  it("le parti del sito sommate danno il totale, e in regola + punti ciechi dà le righe", () => {
    const s = sintesiRegistro(righe, "2026-12");
    expect(s.perGruppo.map((g) => [g.gruppo, g.righe, g.inRegola, g.ciechi])).toEqual([["Persone", 3, 2, 1], ["Soldi", 1, 1, 0], ["Mezzi", 2, 1, 1]]);
    for (const k of ["righe", "ciechi", "inRegola", "attesi", "utili"] as const) expect(s.perGruppo.reduce((a, g) => a + g[k], 0)).toBe(s[k]);
    for (const g of [s, ...s.perGruppo]) expect(g.inRegola + g.ciechi).toBe(g.righe);
  });
  it("un mese che il registro non ha non conta come atteso né come mancante", () => {
    const s = sintesiRegistro(righe, "2027-01");
    expect(s.attesi).toBe(0);
    expect(s.ciechi).toBe(2); // i punti ciechi restano: sono dei mesi che ci sono
    expect(mancantiNelMese(righe, "2027-01")).toBe(0);
  });
  it("la riga «Mancano» conta le righe oltre la scadenza mese per mese", () => {
    expect(mancantiNelMese(righe, "2026-11")).toBe(1);
    expect(mancantiNelMese(righe, "2026-12")).toBe(1);
  });
  it("i file seguiti: indietro, mai caricati e a posto, in tutto e per parte", () => {
    expect([statoFile("ok"), statoFile("guarda"), statoFile("nd"), statoFile("rosso")]).toEqual(["ok", "indietro", "mai", "ok"]);
    const f = sintesiFile([{ gruppo: "Persone", stato: "ok" }, { gruppo: "Persone", stato: "guarda" }, { gruppo: "Mezzi", stato: "nd" }, { gruppo: "Mezzi", stato: "ok" }, { gruppo: "Mezzi", stato: "ok" }]);
    expect(f).toMatchObject({ tutti: 5, ok: 3, indietro: 1, mai: 1 });
    expect(f.perGruppo).toEqual([{ gruppo: "Persone", tutti: 2, conScadenza: 2, ok: 1, indietro: 1, mai: 0, senza: 0, dubbio: 0 }, { gruppo: "Mezzi", tutti: 3, conScadenza: 3, ok: 2, indietro: 0, mai: 1, senza: 0, dubbio: 0 }]);
    expect(sintesiFile([])).toMatchObject({ tutti: 0, ok: 0, indietro: 0, mai: 0, perGruppo: [] });
  });
  it("un file senza scadenza si conta a parte: mai indietro, mai «mai caricato», mai «a posto»", () => {
    const senza = { gruppo: "Mezzi", stato: "ok", senzaScadenza: true } as const;
    const f = sintesiFile([{ gruppo: "Mezzi", stato: "guarda" }, { gruppo: "Mezzi", stato: "ok" }, senza, senza]);
    expect(f).toMatchObject({ tutti: 4, conScadenza: 2, ok: 1, indietro: 1, mai: 0, senza: 2 });
    expect(f.ok + f.indietro + f.mai).toBe(f.conScadenza);
    expect([statoDi(senza), statoDi({ stato: "nd", senzaScadenza: true }), statoDi({ stato: "nd" })]).toEqual(["senza", "senza", "mai"]);
  });
});

describe("quando è stata letta l'ultima Lista Targhe", () => {
  const g = (d: string) => new Date(`${d}T10:00:00Z`);
  it("la riga più recente del registro che ha applicato una Lista, dalla pagina o dalla sessione", () => {
    expect(giornoUltimaLista([{ action: "flotta.aggiorna", meta: { fonte: "Lista Targhe di prova.xlsx" }, createdAt: g("2031-03-03") }, { action: "flotta.riconciliazione", meta: { lista: "Lista.xlsx" }, createdAt: g("2031-03-10") }])).toEqual(g("2031-03-10"));
  });
  it("una riga senza il nome della Lista non conta; senza righe non si sa", () => {
    expect(giornoUltimaLista([{ action: "flotta.riconciliazione", meta: { crea: 0 }, createdAt: g("2031-03-10") }, { action: "flotta.aggiorna", meta: { fonte: "Lista.xlsx" }, createdAt: g("2031-03-03") }])).toEqual(g("2031-03-03"));
    expect(giornoUltimaLista([{ action: "flotta.aggiorna", meta: null, createdAt: g("2031-03-10") }])).toBeNull();
    expect(giornoUltimaLista([])).toBeNull();
  });
});

describe("sintesi di Mezzi → Elenco", () => {
  const mezzo = (x: Partial<MezzoConDate> & { targa: string }): MezzoConDate => ({ id: x.targa, station: "AAA1", stato: "ATTIVO", proprieta: false, scadenzaBollo: null, prossimaRevisione: null, scadenzaAssicurazione: null, ...x });
  const mezzi = [
    mezzo({ targa: "XX001XX", proprieta: true, scadenzaBollo: "2026-12-28", prossimaRevisione: "2026-12-10", scadenzaAssicurazione: "2027-06-30" }),
    mezzo({ targa: "XX002XX", prossimaRevisione: "2026-12-19" }), // a noleggio: la revisione la segue il noleggiatore
    mezzo({ targa: "XX003XX", stato: "DISMESSO", proprieta: true, scadenzaBollo: "2026-12-20" }),
    mezzo({ targa: "XX004XX" }), // senza date: non compare
  ];
  it("scadenze dei mezzi in elenco: stessa regola del semaforo, dalla più vicina", () => {
    const s = scadenzeElenco(mezzi, "2026-12-18");
    expect(s.tutte.map((x) => [x.targa, x.tipo, x.giorni])).toEqual([["XX001XX", "REVISIONE", -8], ["XX001XX", "BOLLO", 10], ["XX001XX", "ASSICURAZIONE", 194]]);
    expect(s.vicine.map((x) => x.tipo)).toEqual(["REVISIONE", "BOLLO"]);
    expect(s.scadute).toBe(1);
  });
  it("senza nessuna data l'elenco è vuoto: il dato manca, non è «nessuna scadenza»", () => {
    expect(scadenzeElenco([mezzo({ targa: "XX004XX" })], "2026-12-18")).toEqual({ tutte: [], vicine: [], scadute: 0 });
  });
  it("il giorno della scadenza a 30 giorni è ancora vicino, a 31 no", () => {
    const s = scadenzeElenco([mezzo({ targa: "XX005XX", scadenzaBollo: "2027-01-17", scadenzaAssicurazione: "2027-01-18" })], "2026-12-18");
    expect(s.vicine.map((x) => [x.tipo, x.giorni])).toEqual([["BOLLO", 30]]);
  });
  it("quando: in parole", () => {
    expect([quando(-8), quando(-1), quando(0), quando(1), quando(12)]).toEqual(["scaduta da 8 giorni", "scaduta ieri", "oggi", "domani", "tra 12 giorni"]);
  });
  it("un collegamento all'elenco con gli stessi filtri di adesso diventa solo l'ancora", () => {
    expect(ancoraSeQui("/vehicles#elenco", "/vehicles", {})).toBe("#elenco");
    expect(ancoraSeQui("/vehicles?stato=ATTIVO&station=s1#elenco", "/vehicles", { station: "s1", stato: "ATTIVO" })).toBe("#elenco");
    // filtri diversi, o un parametro in più nell'indirizzo di adesso: resta l'indirizzo intero
    expect(ancoraSeQui("/vehicles?stato=ATTIVO#elenco", "/vehicles", {})).toBe("/vehicles?stato=ATTIVO#elenco");
    expect(ancoraSeQui("/vehicles#elenco", "/vehicles", { noleggio: "Società di prova" })).toBe("/vehicles#elenco");
    expect(ancoraSeQui("/vehicles?stato=ATTIVO#elenco", "/vehicles", { stato: "ATTIVO", ordine: "canone" })).toBe("/vehicles?stato=ATTIVO#elenco");
    // un parametro vuoto nell'indirizzo non conta; un'altra pagina e un indirizzo senza ancora non si toccano
    expect(ancoraSeQui("/vehicles#elenco", "/vehicles", { stato: undefined, error: "" })).toBe("#elenco");
    expect(ancoraSeQui("/orders#elenco", "/vehicles", {})).toBe("/orders#elenco");
    expect(ancoraSeQui("/vehicles?stato=ATTIVO", "/vehicles", { stato: "ATTIVO" })).toBe("/vehicles?stato=ATTIVO");
  });
});
