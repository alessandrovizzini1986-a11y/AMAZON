import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { colonnaSalvata, fraseNonLetti, fraseSalvata, fraseStima, scartoScritto, totaleConfrontabile, ultimoVero, type RigaStima } from "../src/app/(app)/costi/sintesi";
import { fraseMalattia, nelPayroll } from "../src/app/(app)/personale-malattia/sintesi";
import { fraseRotta, infoRotta } from "../src/app/(app)/personale-rotta/sintesi";
import { leggiZtl, nonEFileZtl } from "@/domain/costi/fo";
import { COSTO_ORA_BASE, costiCambiati, costiOraBase } from "@/domain/costi/metaMese";

// dati inventati
const pagina = (f: string) => readFileSync(`src/app/(app)/${f}`, "utf8");
const riga = (mese: string, std: [number | null, number | null], sic: [number | null, number | null], fatturato: number | null = null): RigaStima => ({ mese, STD: { stima: std[0], vero: std[1] }, SIC: { stima: sic[0], vero: sic[1] }, fatturato });

describe("Costo del personale: di quanto abbiamo sbagliato la stima", () => {
  const righe = [riga("2026-12", [1000, null], [null, null]), riga("2026-11", [95000, 100000], [51000, null], 400000), riga("2026-10", [110000, 100000], [50500, 50000], null), riga("2026-09", [null, 90000], [null, 40000])];
  it("ogni gruppo ha il suo ultimo mese con il costo vero", () => {
    expect(ultimoVero(righe, "STD")!.mese).toBe("2026-11");
    expect(ultimoVero(righe, "SIC")!.mese).toBe("2026-10");
    expect(fraseStima(righe, "STD")).toBe("Somministrati, novembre 2026: avevamo stimato 95.000 €, la fattura dell'agenzia è 100.000 €: la stima era troppo bassa (-5 %).");
    expect(fraseStima(righe, "SIC")).toBe("Dipendenti, ottobre 2026: il costo vero è la paga del 27 novembre. Avevamo stimato 50.500 €, è stata 50.000 €: la stima era troppo alta (+1 %).");
  });
  it("con una station la frase la nomina; dicembre si paga l'anno dopo", () => {
    expect(fraseStima([riga("2026-12", [null, null], [100, 100])], "SIC", "DER1")).toBe("Dipendenti di DER1, dicembre 2026: il costo vero è la paga del 27 gennaio 2027. Avevamo stimato 100 €, è stata 100 €: la stima era giusta.");
  });
  it("senza stima o senza costo vero non inventa uno scarto", () => {
    expect(fraseStima([riga("2026-09", [null, 90000], [null, 40000])], "STD")).toContain("Non trovo la stima di quel mese");
    expect(fraseStima([riga("2026-12", [1000, null], [null, null])], "STD")).toBe("Somministrati: non trovo ancora un costo vero da confrontare con la stima.");
    expect(scartoScritto(null, 100)).toBe("—");
    expect(scartoScritto(100, null)).toBe("—");
  });
  it("una lettura non riuscita non diventa «non c'è»", () => {
    expect(fraseStima(righe, "STD", "", { vero: true })).toBe("Somministrati: non riesco a leggere le fatture dell'agenzia, quindi non so di quanto avevamo sbagliato. Ricarica la pagina tra poco.");
    expect(fraseStima([], "SIC", "DER1", { vero: true })).toContain("Dipendenti di DER1: non riesco a leggere la paga dei dipendenti");
    const soloVero = [riga("2026-09", [null, 90000], [null, 40000])];
    expect(fraseStima(soloVero, "STD", "", { stima: true })).toBe("Somministrati, settembre 2026: la fattura dell'agenzia è 90.000 €. Non riesco a leggere la stima di quel mese. Ricarica la pagina tra poco.");
    // se la stima di quel mese c'è, un altro mese non letto non cambia la frase
    expect(fraseStima(righe, "STD", "", { stima: true })).toBe(fraseStima(righe, "STD"));
    expect(fraseNonLetti({ STD: {}, SIC: { stima: false, vero: false } })).toBeNull();
    expect(fraseNonLetti({ STD: { stima: true, vero: true }, SIC: { vero: true } })).toBe("Non riesco a leggere le stime dei somministrati, le fatture dell'agenzia e la paga dei dipendenti, per questo qui quei numeri mancano. Ricarica la pagina tra poco.");
  });
  it("una stima senza una station lo dice accanto allo scarto", () => {
    const r = riga("2026-11", [86000, 100000], [40000, 50000]);
    r.STD.mancano = ["DLZ2"]; r.SIC.mancano = ["DLO2", "DLZ2"];
    expect(fraseStima([r], "STD")).toMatch(/troppo bassa \(-14 %\), ma in quella stima mancava DLZ2\.$/);
    expect(fraseStima([r], "SIC")).toMatch(/troppo bassa \(-20 %\), ma in quella stima mancavano DLO2, DLZ2\.$/);
  });
  it("la nota della riga Totale resta fuori dalla striscia in basso", () => {
    expect(pagina("costi/page.tsx")).toContain("<td>Totale<span data-quota");
    expect(pagina("costi/fine-mese/page.tsx")).toContain("&& <> <span");
  });
  it("il totale conta solo i mesi con tutti e due i numeri, e la quota solo se ogni mese ha il fatturato", () => {
    expect(totaleConfrontabile(righe, "STD")).toEqual({ mesi: 2, stima: 205000, vero: 200000, fatturato: null });
    expect(totaleConfrontabile(righe.slice(0, 2), "STD")).toEqual({ mesi: 1, stima: 95000, vero: 100000, fatturato: 400000 });
    expect(totaleConfrontabile(righe.slice(0, 2), "SIC")).toBeNull();
  });
});

describe("Costi a fine mese: quanto fa la stima salvata", () => {
  const tutte = new Map(["DER1", "DER2", "DLO2", "DLO4", "DLO5", "DLZ2", "DVN1"].map((s) => [s, 1000] as [string, number]));
  const senza = new Map([...tutte].filter(([s]) => s !== "DLZ2"));
  it("due numeri separati, mai uno solo: sono due mesi di lavoro diversi", () => {
    expect(fraseSalvata("2026-11", colonnaSalvata(tutte), colonnaSalvata(tutte), true)).toBe("Somministrati di novembre 2026: 7.000 €. Busta dei dipendenti pagata il 27 novembre: 7.000 €.");
  });
  it("con la regola vecchia la busta è quella del mese dopo", () => {
    expect(fraseSalvata("2026-10", null, colonnaSalvata(tutte), false)).toBe("Somministrati: per ottobre 2026 non trovo una stima salvata. Busta dei dipendenti pagata il 27 novembre: 7.000 € (stima salvata con la regola vecchia).");
  });
  it("una station che manca si dice accanto al totale", () => {
    expect(colonnaSalvata(senza)).toEqual({ totale: 6000, mancano: ["DLZ2"] });
    expect(fraseSalvata("2026-11", colonnaSalvata(senza), null, false)).toBe("Somministrati di novembre 2026: 6.000 € (senza DLZ2). Dipendenti: per novembre 2026 non trovo una stima salvata.");
    expect(fraseSalvata("2026-12", null, null, false)).toBe("Per dicembre 2026 non trovo una stima salvata.");
  });
  it("una stima non letta non è una stima che non c'è", () => {
    expect(fraseSalvata("2026-11", undefined, undefined, false)).toBe("Non riesco a leggere le stime salvate di novembre 2026. Ricarica la pagina tra poco.");
    expect(fraseSalvata("2026-11", undefined, colonnaSalvata(tutte), true)).toBe("Somministrati: non riesco a leggere la stima di novembre 2026. Ricarica la pagina tra poco. Busta dei dipendenti pagata il 27 novembre: 7.000 €.");
    expect(fraseSalvata("2026-11", null, undefined, false)).toBe("Somministrati: per novembre 2026 non trovo una stima salvata. Dipendenti: non riesco a leggere la stima di novembre 2026. Ricarica la pagina tra poco.");
  });
});

describe("Costo della malattia", () => {
  it("i mesi dei payroll in una frase", () => {
    expect(nelPayroll(["2026-11"])).toBe("nelle paghe di novembre 2026");
    expect(nelPayroll(["2026-11", "2026-10"])).toBe("nelle paghe di ottobre e novembre 2026");
    expect(nelPayroll(["2026-09", "2026-10", "2026-11"])).toBe("nelle paghe da settembre a novembre 2026");
    expect(nelPayroll(["2025-12", "2026-01", "2026-02"])).toBe("nelle paghe da dicembre 2025 a febbraio 2026");
    expect(nelPayroll(["2026-07", "2026-09", "2026-11"])).toBe("nelle paghe di luglio, settembre e novembre 2026");
  });
  it("dice che ci sono anche gli infortuni e gli oneri, e di chi è il numero", () => {
    const x = { costo: 12345.6, carenza: 60, lordo: 100, mesi: ["2026-11"], station: "", filtrate: null };
    expect(fraseMalattia(x)).toBe("La malattia e gli infortuni dei dipendenti sono costati 12.346 €, con oneri, nelle paghe di novembre 2026. Più della metà viene dai primi tre giorni di ogni malattia, che paga l'azienda.");
    expect(fraseMalattia({ ...x, carenza: 50, station: "DER2" })).toBe("La malattia e gli infortuni dei dipendenti di DER2 sono costati 12.346 €, con oneri, nelle paghe di novembre 2026.");
    expect(fraseMalattia({ ...x, carenza: 0, filtrate: 3 })).toContain("delle 3 persone in elenco");
    expect(fraseMalattia({ ...x, filtrate: 0 })).toBe("Con questi filtri non c'è nessuna persona.");
  });
  it("la pagina non dice più che la riduzione della carenza scatta da sola", () => {
    const t = pagina("personale-malattia/MalattiaClient.tsx");
    for (const no of [/ripetitori \(/i, /solo ripetitori/i, /54 bis/, /andava ridotto/, /oltre il 3° evento/, /riquadro in alto/]) expect(t, String(no)).not.toMatch(no);
    expect(t).toContain('href="/personale-buste/controlli?vista=carenza&station=tutte"');
    expect(readFileSync("content/vademecum/12-regole-contrattuali.md", "utf8")).toContain("Non scatta da sola");
    expect(pagina("personale-buste/controlli/page.tsx")).not.toContain("la carenza va ridotta");
  });
});

describe("Costo per rotta", () => {
  const x = { mesi: ["2026-11"], station: "", cerca: false, driver: 40, costoRotta: 200.4, senza: 180.2, assenze: 5000 };
  it("il mese scelto, la media dei driver e quanto pesano le assenze", () => {
    expect(fraseRotta(x)).toBe("A novembre 2026 un autista dipendente è costato in media 200 € per ogni rotta fatta. Senza le assenze sarebbero stati 180 €: le assenze sono costate in tutto 5.000 €.");
    expect(fraseRotta({ ...x, mesi: ["2026-04"], station: "DER1", assenze: 0 })).toBe("Ad aprile 2026 un autista dipendente di DER1 è costato in media 200 € per ogni rotta fatta.");
    expect(fraseRotta({ ...x, mesi: ["2026-01", "2026-03", "2026-04"], assenze: 0 })).toMatch(/^Nei 3 mesi tra gennaio 2026 e aprile 2026 un autista/);
    expect(fraseRotta({ ...x, costoRotta: null })).toContain("non te lo so dire");
    expect(fraseRotta({ ...x, driver: 0, costoRotta: null })).toBe("A novembre 2026 non c'è nessun autista con questi filtri.");
  });
  it("il badge è del periodo che si guarda: definitivo solo se tutto viene dal payroll", () => {
    expect(infoRotta(["2026-11"], [{ fonte: "payroll" }])).toMatchObject({ stato: "definitivo", periodo: "novembre 2026", fonte: "file delle paghe; rotte dal calendario delle buste" });
    expect(infoRotta(["2026-11"], [{ fonte: "payroll" }, { fonte: "misto" }])).toMatchObject({ stato: "stima", fonte: "file delle paghe dove c'è, altrimenti buste paga; rotte dal calendario delle buste" });
    expect(infoRotta(["2026-11"], [{ fonte: "buste" }]).stato).toBe("stima");
  });
  it("nelle due pagine la frase viene prima dei numeri, i filtri subito dopo e la spiegazione in fondo", () => {
    for (const [f, frase] of [["personale-rotta/RottaClient.tsx", "{fraseRotta("], ["personale-malattia/MalattiaClient.tsx", "{fraseMalattia("]]) {
      const t = pagina(f), posti = [frase, "md:grid-cols-5", 'aria-label="Station"', "Per station<Guida", 'id="come-si-calcola"'].map((x) => t.indexOf(x));
      expect(posti, f).not.toContain(-1);
      expect(posti, f).toEqual([...posti].sort((a, b) => a - b));
      expect(t.match(/<tfoot/g)?.length, f).toBeGreaterThanOrEqual(2);
      // chi non ha una station ha una riga sua: la tabella torna con il numero in testa
      expect(t, f).toContain('|| "Senza station"}</td>');
    }
  });
});

describe("Stima di metà mese: costi orari cambiati su un computer", () => {
  const base = costiOraBase([], "2026-12-01");
  it("conta solo quelli diversi dalla base di oggi; le trasferte no", () => {
    expect(costiCambiati(base, base)).toEqual([]);
    // sul PC si salvano tutte le voci: quelle uguali alla base non sono cambiate
    expect(costiCambiati({ ...base, ...COSTO_ORA_BASE, magg50: 30, trasfOrd: 99 }, base)).toEqual([{ voce: "magg50", ora: 30, partenza: COSTO_ORA_BASE.magg50 }]);
  });
});

describe("File ZTL e parcheggi", () => {
  it("un file senza la tabella dei permessi non sostituisce quello buono e lo dice", () => {
    expect(leggiZtl([["Nome", "Ore"], ["x", 8]])).toEqual([]);
    expect(nonEFileZtl("prova.xlsx")).toContain("non trovo la tabella dei permessi");
    const t = pagina("costi/fine-mese/FineMeseClient.tsx");
    expect(t.indexOf("if (!permessi?.length)")).toBeGreaterThan(0);
    expect(t.indexOf("if (!permessi?.length)")).toBeLessThan(t.indexOf("setZtl({ nome: f.name, permessi })"));
  });
  it("Quanto ci resta e Rimborsi aprono i parcheggi, che nei Parametri hanno la loro ancora", () => {
    expect(pagina("conto-economico/page.tsx")).toContain('"/costi/parametri#parcheggi"');
    expect(pagina("fatture-amazon/rimborsi/page.tsx")).toContain('"/costi/parametri#parcheggi"');
    expect(pagina("costi/parametri/page.tsx")).toMatch(/id=\{k === primoParcheggio \? "parcheggi"/);
  });
});
