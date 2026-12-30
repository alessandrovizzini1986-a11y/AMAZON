import { describe, expect, it } from "vitest";
import { codiceSegnalibroQ8, controllaFile, parametriRicerca, periodiDaScaricare, PERCORSI_Q8, PORTALE_Q8, Q8, righeDellaRicerca, type RichiestaQ8, type RispostaQ8 } from "@/domain/q8/giro";
import { carteDaExport, fraseCarte, pianoCarte, type CartaQ8, type CartaSito } from "@/domain/q8/carte";
import { giroQ8, scaricaMese, type FileQ8 } from "@/app/giro-q8/giro";
import { fraseFine, fraseMese } from "@/app/giro-q8/sintesi";

const dic = periodiDaScaricare("2026-12-29")[0];
const risposta = (x: Partial<RispostaQ8>): RispostaQ8 => ({ tipo: "risposta", id: 1, status: 200, ...x });
const file = (x: Partial<FileQ8> = {}): FileQ8 => ({ anno: 2026, mese: 12, righeExport: 100, tenute: 80, totale: 1000, giorni: ["2026-12-01", "2026-12-29"], ...x });

/** Un portale finto: ricerca, export, stato (pronto alla seconda domanda), file. Tiene il conto delle chiamate. */
function portale(over: Partial<Record<"ricerca" | "avvio" | "stato" | "file", RispostaQ8>> = {}) {
  const chiamate: RichiestaQ8[] = [];
  let stati = 0;
  const leggi = async (r: RichiestaQ8): Promise<RispostaQ8> => {
    chiamate.push(r);
    if (r.percorso === Q8.ricerca) return over.ricerca ?? risposta({ body: { recordsTotal: 100, recordsFiltered: 100, data: [], error: null } });
    if (r.percorso === Q8.avvio) return over.avvio ?? risposta({ body: { id: "abc-1", status: "RUNNING" } });
    if (r.percorso.startsWith(Q8.stato)) return over.stato ?? risposta({ body: { status: ++stati > 1 ? "DONE" : "RUNNING" } });
    return over.file ?? risposta({ file: new ArrayBuffer(8) });
  };
  return { leggi, chiamate };
}
const dip = (p: ReturnType<typeof portale>, f: FileQ8 = file(), salvati: FileQ8[] = []) => ({
  leggi: p.leggi, apri: async () => f, tenutePrima: () => 75 as number | null, pausa: async () => {},
  salva: async (x: FileQ8) => { salvati.push(x); return { nuovi: 5, tolti: 0 }; },
});

describe("scarico di ogni giorno da Q8: i periodi", () => {
  it("a mese avviato solo il mese in corso, dal 1° a oggi", () => {
    expect(periodiDaScaricare("2026-12-29")).toEqual([{ anno: 2026, mese: 12, dal: "01/12/2026", al: "29/12/2026", intero: false }]);
  });
  it("nei primi cinque giorni anche il mese prima, intero, e per primo", () => {
    expect(periodiDaScaricare("2027-01-03")).toEqual([
      { anno: 2026, mese: 12, dal: "01/12/2026", al: "31/12/2026", intero: true },
      { anno: 2027, mese: 1, dal: "01/01/2027", al: "03/01/2027", intero: false },
    ]);
    expect(periodiDaScaricare("2027-03-05")[0].al).toBe("28/02/2027");
    expect(periodiDaScaricare("2027-03-06")).toHaveLength(1);
  });
  it("la ricerca porta le date del periodo", () => {
    const p = parametriRicerca(dic);
    expect(p.dataInizio).toBe("01/12/2026"); expect(p.dataFine).toBe("29/12/2026");
  });
});

describe("scarico da Q8: il file si salva solo se è quello chiesto", () => {
  const base = { periodo: dic, attese: [100], anno: 2026, mese: 12, righeExport: 100, tenute: 80, giorni: ["2026-12-01", "2026-12-29"], tenutePrima: 75 };
  it("tutto torna: si salva", () => expect(controllaFile(base)).toBeNull());
  it("righe diverse dalla ricerca: no (l'export usa l'ultima ricerca della sessione)", () => expect(controllaFile({ ...base, righeExport: 42 })).toMatch(/100 righe.*42/));
  it("altro mese: no", () => expect(controllaFile({ ...base, mese: 11 })).toMatch(/11\/2026/));
  it("rifornimenti di un altro mese dentro: no", () => expect(controllaFile({ ...base, giorni: ["2026-11-30", "2026-12-02"] })).toMatch(/altro mese/));
  it("rifornimenti dopo l'ultimo giorno chiesto: no", () => expect(controllaFile({ ...base, giorni: ["2026-12-30"] })).toMatch(/dopo l'ultimo giorno/));
  it("molti meno rifornimenti di quelli già nel sito: no", () => expect(controllaFile({ ...base, tenute: 60, tenutePrima: 100 })).toMatch(/già 100/));
  it("un mese mai salvato non ha un confronto", () => expect(controllaFile({ ...base, tenute: 1, tenutePrima: null })).toBeNull());
  it("la risposta della ricerca: righe trovate, errore, forma non attesa", () => {
    expect(righeDellaRicerca({ recordsTotal: 5201, recordsFiltered: 428 })).toEqual({ righe: [428, 5201], errore: null });
    expect(righeDellaRicerca({ recordsTotal: 0, recordsFiltered: 0, error: "Restringere la ricerca" })?.errore).toBe("Restringere la ricerca");
    expect(righeDellaRicerca("<html>")).toBeNull();
    expect(righeDellaRicerca({ data: [] })).toBeNull();
  });
});

describe("scarico da Q8: la sequenza", () => {
  it("ricerca, avvio, attesa, file, salvataggio: in quest'ordine", async () => {
    const p = portale(), salvati: FileQ8[] = [];
    const e = await scaricaMese(dic, dip(p, file(), salvati));
    expect(p.chiamate.map((c) => c.percorso)).toEqual([Q8.ricerca, Q8.avvio, Q8.stato + "abc-1", Q8.stato + "abc-1", Q8.file + "abc-1"]);
    expect(p.chiamate[1].parametri).toEqual({ fmt: "EXCEL" });
    expect(p.chiamate[4].formato).toBe("file");
    expect(e).toMatchObject({ stato: "salvato", rifornimenti: 80, nuovi: 5, ultimo: "2026-12-29" });
    expect(salvati).toHaveLength(1);
  });
  it("ogni indirizzo chiesto è tra quelli che il preferito può leggere", async () => {
    const p = portale(); await scaricaMese(dic, dip(p));
    for (const c of p.chiamate) expect(PERCORSI_Q8.some((x) => c.percorso.startsWith(x))).toBe(true);
    expect(PERCORSI_Q8.some((x) => Q8.carte.startsWith(x))).toBe(true);
  });
  it("file diverso dalla ricerca: niente si salva", async () => {
    const p = portale(), salvati: FileQ8[] = [];
    const e = await scaricaMese(dic, dip(p, file({ righeExport: 7 }), salvati));
    expect(e.stato).toBe("errore"); expect(salvati).toHaveLength(0);
  });
  it("Q8 ha fatto uscire l'utente: fermo, niente si salva e il mese dopo non si prova", async () => {
    const p = portale({ ricerca: risposta({ blocco: "login" }) }), salvati: FileQ8[] = [];
    const esiti = await giroQ8(periodiDaScaricare("2027-01-03"), dip(p, file(), salvati));
    expect(esiti).toHaveLength(1); expect(esiti[0]).toMatchObject({ stato: "fermo", blocco: "login" });
    expect(salvati).toHaveLength(0); expect(p.chiamate).toHaveLength(1);
  });
  it("la pagina di Q8 non risponde: fermo", async () => {
    const e = await scaricaMese(dic, dip(portale({ avvio: risposta({ status: 0 }) })));
    expect(e).toMatchObject({ stato: "fermo", blocco: "muta" });
  });
  it("ricerca senza righe, export non avviato, file mai pronto: errore e niente salvato", async () => {
    const salvati: FileQ8[] = [];
    for (const over of [{ ricerca: risposta({ body: { recordsTotal: 0, recordsFiltered: 0 } }) }, { avvio: risposta({ body: {} }) }, { stato: risposta({ body: { status: "RUNNING" } }) }, { stato: risposta({ body: { status: "ERROR" } }) }, { file: risposta({}) }]) {
      expect((await scaricaMese(dic, dip(portale(over), file(), salvati))).stato).toBe("errore");
    }
    expect(salvati).toHaveLength(0);
  });
  it("un file che non si apre non si salva", async () => {
    const d = dip(portale());
    const e = await scaricaMese(dic, { ...d, apri: async () => { throw new Error("non è un export"); } });
    expect(e).toMatchObject({ stato: "errore", errore: "non è un export" });
  });
});

describe("scarico da Q8: il preferito", () => {
  const codice = decodeURIComponent(codiceSegnalibroQ8("https://sito.example/x").slice("javascript:".length));
  it("lavora solo sul portale Q8 e parla solo con il sito", () => {
    expect(codice).toContain(JSON.stringify(PORTALE_Q8));
    expect(codice).toContain('"https://sito.example"');
    expect(codice).toContain("ev.origin!==SITO||ev.source!==w");
    expect(codice).toContain("location.origin!==Q8");
  });
  it("legge e basta: solo GET, solo gli indirizzi permessi, niente cookie né archivi del browser", () => {
    expect(codice).not.toMatch(/method\s*:|POST|PUT|DELETE/);
    expect(codice).not.toMatch(/document\.cookie|localStorage|sessionStorage|password\s*=|\.value/);
    expect(codice).toContain(JSON.stringify(PERCORSI_Q8));
    expect(codice).toContain("lettura non permessa");
  });
  it("le carte: apre la loro pagina e basta; i PIN non sono tra gli indirizzi permessi", () => {
    expect(codice).toContain('CARTE="/private/carte"'); expect(codice).toContain("f.src=CARTE");
    expect(PERCORSI_Q8.some((x) => "/private/carte/pin/visualizza".startsWith(x))).toBe(false);
  });
  it("è codice che si può eseguire", () => { expect(() => new Function(codice.replace(/^\(\(\)=>/, "return (()=>").replace(/\)\(\)$/, ")"))).not.toThrow(); });
});

describe("scarico da Q8: le frasi", () => {
  const salvato = { periodo: dic, stato: "salvato" as const, rifornimenti: 4500, nuovi: 16, tolti: 0, totale: 1, ultimo: "2026-12-29" };
  it("dice cosa è arrivato e fin dove", () => {
    expect(fraseMese(salvato, { rifornimenti: 4484, ultimo: "2026-12-28" })).toBe("dicembre 2026: 16 rifornimenti nuovi, 4.500 in tutto, fino al 29/12 (prima arrivavo al 28/12).");
    expect(fraseMese({ ...salvato, nuovi: 0 }, null)).toMatch(/niente di nuovo/);
    expect(fraseMese({ periodo: dic, stato: "errore", errore: "x." }, null)).toBe("dicembre 2026: x. Nel sito resta quello di prima.");
  });
  it("«Fatto» solo se tutti i mesi di oggi sono salvati", () => {
    expect(fraseFine([salvato], 1)).toMatchObject({ ok: true });
    expect(fraseFine([salvato], 2).ok).toBe(false);
    expect(fraseFine([{ periodo: dic, stato: "errore", errore: "x" }], 1)).toMatchObject({ ok: false, testo: expect.stringMatching(/Non ho salvato niente/) });
    expect(fraseFine([{ ...salvato, nuovi: 0 }], 1).testo).toMatch(/Niente di nuovo/);
  });
});

describe("carte dal portale Q8", () => {
  const q = (pan: string, identificativo: string, x: Partial<CartaQ8> = {}): CartaQ8 => ({ pan, numeroCarta: null, identificativo, targa: null, centroCosto: "5569", bloccata: false, dataBlocco: null, ...x });
  const s = (pan: string, identificativo: string, x: Partial<CartaSito> = {}): CartaSito => ({ pan, identificativo, targa: null, centroCosto: "5569", bloccata: "NO", ds: "DLO2", ordine: 1, ...x });
  const tante = Array.from({ length: 300 }, (_, i) => String(7028011648400000000n + BigInt(i)));
  const base = (n = 300) => ({ sito: tante.slice(0, n).map((p, i) => s(p, `AMZ${i}`, { ordine: i })), q8: tante.slice(0, n).map((p, i) => q(p, `AMZ${i}`)) });

  it("legge l'export: solo AMZ e GLS, gli altri clienti si contano e basta, niente PIN", () => {
    const righe = [
      ["Cod. Main", "PAN", "N. Carta/Emissione", "Nominativo driver (dato personale)", "Targa", "Bloccata", "Data blocco", "Centro di costo", "Tipo PIN"],
      ["1", "7028011648400000001", "00001-01", "amz001", "gs019jv", "NO", "", "5569", "Fisico"],
      ["1", "7028011648400000002", "00002-01", "GLS010", "GLS010", "SI", "03/11/2026", "5565", "Fisico"],
      ["1", "7028011648400000003", "00003-01", "LOR004", "", "NO", "", "5534", "Fisico"],
    ];
    const r = carteDaExport([{ name: "Carte", rows: righe }] as never)!;
    expect(r.altre).toBe(1);
    expect(r.carte).toEqual([
      { pan: "7028011648400000001", numeroCarta: "00001-01", identificativo: "AMZ001", targa: "GS019JV", centroCosto: "5569", bloccata: false, dataBlocco: null },
      { pan: "7028011648400000002", numeroCarta: "00002-01", identificativo: "GLS010", targa: "GLS010", centroCosto: "5565", bloccata: true, dataBlocco: "2026-11-03" },
    ]);
    expect(JSON.stringify(r)).not.toMatch(/pin/i);
    expect(carteDaExport([{ name: "x", rows: [["a", "b"]] }] as never)).toBeNull();
  });
  it("niente è cambiato: niente da fare", () => {
    const { sito, q8 } = base();
    expect(pianoCarte(sito, q8, "2026-12-30")).toEqual({ nuove: [], bloccate: [], sbloccate: [], cambiate: [] });
  });
  it("carta nuova: prende la station della carta con la stessa punzonatura, altrimenti resta senza", () => {
    const { sito, q8 } = base();
    const p = pianoCarte(sito, [...q8, q("7028011648409999991", "AMZ5"), q("7028011648409999992", "GLS777")], "2026-12-30");
    if ("errore" in p) throw new Error(p.errore);
    expect(p.nuove.map((c) => [c.identificativo, c.ds, c.appalto])).toEqual([["AMZ5", "DLO2", "AMZ"], ["GLS777", null, "GLS"]]);
  });
  it("attiva nel sito e non più tra le attive di Q8: bloccata da oggi; bloccata nel sito e attiva su Q8: torna attiva", () => {
    const { sito, q8 } = base();
    sito[3].bloccata = "SI";
    const p = pianoCarte(sito, q8.filter((c) => c.pan !== tante[7]), "2026-12-30");
    if ("errore" in p) throw new Error(p.errore);
    expect(p.bloccate).toEqual([{ pan: tante[7], identificativo: "AMZ7", dataBlocco: "2026-12-30" }]);
    expect(p.sbloccate).toEqual([{ pan: tante[3], identificativo: "AMZ3" }]);
  });
  it("una carta già bloccata nel sito e assente da Q8 non si tocca (resta la sua data)", () => {
    const { sito, q8 } = base();
    sito[9].bloccata = "SI";
    const p = pianoCarte(sito, q8.filter((c) => c.pan !== tante[9]), "2026-12-30");
    expect(p).toMatchObject({ bloccate: [], sbloccate: [] });
  });
  it("punzonatura, targa o centro di costo cambiati; un campo vuoto su Q8 non cancella quello del sito", () => {
    const { sito, q8 } = base();
    q8[1] = q(tante[1], "AMZ900", { targa: "AB123CD" }); sito[2].targa = "ZZ999ZZ"; q8[2].centroCosto = null;
    const p = pianoCarte(sito, q8, "2026-12-30");
    if ("errore" in p) throw new Error(p.errore);
    expect(p.cambiate).toEqual([{ pan: tante[1], identificativo: "AMZ900", targa: "AB123CD", centroCosto: "5569", cosa: ["punzonatura", "targa"] }]);
  });
  it("le carte degli altri clienti nel sito non c'entrano e non si bloccano", () => {
    const { sito, q8 } = base();
    const p = pianoCarte([...sito, s("999000111222333", "LOR004")], q8, "2026-12-30");
    expect(p).toMatchObject({ bloccate: [] });
  });
  it("elenco a metà: non si cambia niente", () => {
    const { sito, q8 } = base();
    expect(pianoCarte(sito, q8.slice(0, 50), "2026-12-30")).toMatchObject({ errore: expect.stringMatching(/solo 50/) });
    expect(pianoCarte(sito, q8.slice(0, 220), "2026-12-30")).toMatchObject({ errore: expect.stringMatching(/220 delle 300/) });
  });
  it("la frase", () => {
    expect(fraseCarte({ nuove: 0, senzaStation: 0, bloccate: 0, sbloccate: 0, cambiate: 0 })).toBe("Carte: nessun cambio.");
    expect(fraseCarte({ nuove: 2, senzaStation: 1, bloccate: 24, sbloccate: 0, cambiate: 0 })).toBe("Carte: 2 carte nuove (una senza station: va detta in Fuel card e Telepass), 24 segnate bloccate.");
  });
});

describe("carte da Q8: l'elenco arrivato come testo", () => {
  const testa = "Cod. Main;Cod. fatt.;Rag. Soc.;PAN;N. Carta/Emissione;Data emissione;Data Scadenza;Nominativo driver (dato personale);Targa;Bloccata;Data blocco;Prodotti;Rich. km;Centro di costo";
  const riga = (pan: string, id: string, targa = "", bl = "No") => `1;2;"Azienda; di prova";${pan};${pan.slice(-5)}/1;01/01/2026;01/01/2030;${id};${targa};${bl};;GASOLIO;Si;5569`;
  it("CSV con il punto e virgola: tiene le nostre, conta le altre, e le virgolette proteggono il separatore", async () => {
    const { carteDaTesto } = await import("@/domain/q8/carte");
    const r = carteDaTesto("\uFEFF" + [testa, riga("7000000000000000011", "AMZ001", "aa111bb"), riga("7000000000000000029", "GLS002"), riga("7000000000000000037", "ALTRO")].join("\r\n"));
    expect(r?.carte.map((c) => [c.pan, c.identificativo, c.targa, c.centroCosto])).toEqual([["7000000000000000011", "AMZ001", "AA111BB", "5569"], ["7000000000000000029", "GLS002", null, "5569"]]);
    expect(r?.altre).toBe(1);
  });
  it("tabella HTML con il nome di un Excel: si legge lo stesso", async () => {
    const { carteDaTesto } = await import("@/domain/q8/carte");
    const tr = (celle: string[], t = "td") => `<tr>${celle.map((c) => `<${t} class="x">${c}</${t}>`).join("")}</tr>`;
    const r = carteDaTesto(`<html><table>${tr(testa.split(";"), "th")}${tr(riga("7000000000000000011", "AMZ001").replace('"Azienda; di prova"', "Azienda").split(";"))}</table></html>`);
    expect(r?.carte).toHaveLength(1);
  });
  it("un testo qualsiasi non è l'elenco delle carte", async () => {
    const { carteDaTesto, ritrattoFile } = await import("@/domain/q8/carte");
    expect(carteDaTesto("ciao;mondo\n1;2")).toBeNull();
    expect(carteDaTesto("")).toBeNull();
    // il ritratto di un file non capito non porta mai cifre
    expect(ritrattoFile(new TextEncoder().encode("PAN 7000000000000000011").buffer as ArrayBuffer, "text/plain")).not.toMatch(/\d{3}/);
  });
});
