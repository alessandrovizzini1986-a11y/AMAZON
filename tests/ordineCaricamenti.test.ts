import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { fraseDaRegistrare, fraseNienteDaRegistrare, fraseRegistrate } from "@/app/(app)/fatture-amazon/importa/sintesi";
import { avvisoCostoMese, costoDellaFattura, improntaFile, puntoFatture, puntoLista, restaDaSalvare, type FileFattura } from "@/app/(app)/vehicles/aggiorna/sintesi";
import { DESTINAZIONI } from "@/domain/riconosciFile";
import { cosaSiPerde } from "@/domain/telepass/storico";
import { altriFiltri, confrontoCentri, DEFAULT_FILTRI, EMPTY_FILTRI, filtriAccesi } from "@/domain/officine";

const pagina = (p: string) => readFileSync(`src/app/(app)/${p}`, "utf8");

describe("PDF delle fatture: entrano nel sito quando si scaricano o si copiano le righe", () => {
  it("lo dice prima, e dopo dice quante ne ha registrate", () => {
    expect(fraseDaRegistrare(1)).toBe("Una fattura letta, non ancora salvata: entra nel sito quando scarichi o copi le righe.");
    expect(fraseDaRegistrare(12)).toMatch(/^12 fatture lette, non ancora salvate: entrano/);
    expect(fraseRegistrate(1)).toBe("1 fattura registrata nel sito.");
    expect(fraseRegistrate(12)).toBe("12 fatture registrate nel sito.");
  });
  it("con fatture che il sito ha già non chiede niente", () => {
    expect(fraseNienteDaRegistrare(20, 0)).toBe("Niente da salvare: queste fatture il sito le ha già.");
    expect(fraseNienteDaRegistrare(1, 0)).toBe("Niente da salvare: questa fattura il sito ce l'ha già.");
  });
  it("con fatture a posto e file non letti insieme dice tutte e due le cose", () => {
    expect(fraseNienteDaRegistrare(20, 1)).toBe("Niente da salvare: 20 fatture il sito le ha già, un file non si è potuto leggere (guarda qui sotto perché).");
    expect(fraseNienteDaRegistrare(0, 3)).toBe("Niente da salvare: 3 file non si sono potuti leggere (guarda qui sotto perché).");
    expect(fraseDaRegistrare(12, 1)).toMatch(/copi le righe\. Un file non si è potuto leggere: guarda qui sotto perché\.$/);
    expect(fraseDaRegistrare(12, 2)).toContain("2 file non si sono potuti leggere");
  });
  it("chi ha trascinato i PDF solo per guardarli li può togliere", () => {
    expect(pagina("fatture-amazon/importa/ImportaClient.tsx")).toContain("Togli i file letti");
  });
});

describe("Aggiorna da Lista Targhe: verde solo quando non resta niente da fare", () => {
  const ald: FileFattura = { nome: "ALD.xlsx", fornitore: "ALD", righe: 40, costo: "no", mese: null, applicata: false };
  const europcar: FileFattura = { nome: "EUROPCAR.xlsx", fornitore: "EUROPCAR", righe: 10, costo: "manca", mese: "2026-11", applicata: false };
  const fatta = (f: FileFattura, x: Partial<FileFattura> = {}): FileFattura => ({ ...f, applicata: true, ...x });
  it("la Lista letta non è una Lista applicata", () => {
    expect(puntoLista(null, false).stato).toBe("da-caricare");
    expect(puntoLista("Lista.xlsx", false)).toEqual({ stato: "letto", testo: "Lista.xlsx: letta, non ancora applicata al sito" });
    expect(puntoLista("Lista.xlsx", true).stato).toBe("fatto");
  });
  it("il costo del mese: serve, è già nel sito, o non si sa", () => {
    const f = { costoMese: true, mese: "2026-11", nelSito: false as boolean | null };
    expect(costoDellaFattura({ ...f, costoMese: false }, "a|1", [])).toBe("no");
    expect(costoDellaFattura(f, "a|1", [])).toBe("manca");
    expect(costoDellaFattura({ ...f, nelSito: true }, "a|1", [])).toBe("nel-sito");
    expect(costoDellaFattura({ ...f, mese: null, nelSito: null }, "a|1", [{ impronta: "b|2", mese: "2026-11" }])).toBe("non-so");
    expect(costoDellaFattura(f, "a|1", [{ impronta: "a|1", mese: "2026-11" }])).toBe("salvato");
    // lo stesso mese salvato adesso da un altro file: il sito il costo ce l'ha
    expect(costoDellaFattura(f, "a|1", [{ impronta: "b|2", mese: "2026-11" }])).toBe("nel-sito");
  });
  it("la fattura Europcar non è a posto finché il costo del mese non è nel sito, anche con la Lista applicata", () => {
    expect(puntoFatture([ald], false).stato).toBe("letto");
    expect(puntoFatture([fatta(ald)], true).stato).toBe("fatto");
    expect(puntoFatture([fatta(ald), fatta(europcar)], true)).toMatchObject({ stato: "letto", testo: expect.stringContaining("il costo del mese non è ancora salvato") });
    expect(puntoFatture([fatta(europcar, { costo: "non-so" })], true)).toMatchObject({ stato: "letto", testo: expect.stringContaining("non so se il costo del mese è già salvato") });
    for (const costo of ["salvato", "nel-sito"] as const) expect(puntoFatture([fatta(ald), fatta(europcar, { costo })], true).stato).toBe("fatto");
  });
  it("una fattura aggiunta dopo «Applica» non fa tornare indietro la Lista: dice che per i suoi canoni serve una nuova «Applica»", () => {
    const p = puntoFatture([fatta(ald), europcar], true);
    expect(p).toEqual({ stato: "letto", testo: "ALD (40): canoni applicati; EUROPCAR (10): letta, non ancora applicata al sito, per i suoi canoni serve una nuova «Applica sul sito»" });
    expect(avvisoCostoMese(europcar, true)).toContain("La Lista è già applicata: per i canoni di questa fattura serve una nuova");
  });
  it("la frase non dice che i canoni sono cambiati prima di «Applica», né che il costo manca quando c'è già", () => {
    expect(avvisoCostoMese(europcar, false)).toBe("Fattura letta. I canoni cambiano solo quando applichi la Lista Targhe. Il costo vero del mese non è ancora salvato.");
    expect(avvisoCostoMese(fatta(europcar), true)).toContain("sono stati applicati");
    expect(avvisoCostoMese({ ...europcar, costo: "nel-sito" }, false)).toMatch(/Il costo di 11\/2026 il sito ce l'ha già: salvalo di nuovo solo se la fattura è cambiata\.$/);
    expect(avvisoCostoMese({ ...europcar, costo: "non-so", mese: null }, false)).toMatch(/Non so se il costo del mese è già salvato\.$/);
  });
  it("l'avviso di uscita resta finché ci sono file non applicati o canoni stimati scelti", () => {
    const r = (x: Partial<Parameters<typeof restaDaSalvare>[0]>) => restaDaSalvare({ lista: false, listaApplicata: false, fatture: [], stimeScelte: 0, ...x });
    expect(r({})).toBe(false);
    expect(r({ lista: true })).toBe(true);
    expect(r({ fatture: [europcar] })).toBe(true);
    // servita come costo del mese: anche senza Lista non resta niente
    expect(r({ fatture: [{ ...europcar, costo: "salvato" }] })).toBe(false);
    expect(r({ lista: true, listaApplicata: true, fatture: [fatta(ald)] })).toBe(false);
    expect(r({ lista: true, listaApplicata: true, fatture: [fatta(ald), europcar] })).toBe(true);
    expect(r({ lista: true, listaApplicata: true, stimeScelte: 3 })).toBe(true);
  });
  it("lo stesso file si riconosce anche se preso due volte", () => {
    expect(improntaFile({ name: "a.xlsx", size: 10 })).toBe(improntaFile({ name: "a.xlsx", size: 10 }));
    expect(improntaFile({ name: "a.xlsx", size: 10 })).not.toBe(improntaFile({ name: "a.xlsx", size: 11 }));
  });
  it("i titoli delle due zone, chiavi di «Portalo lì», non cambiano", () => {
    expect(pagina("vehicles/aggiorna/AggiornaClient.tsx")).toContain('titolo="File della flotta"');
    expect(pagina("vehicles/aggiorna/FatturaMese.tsx")).toContain('titolo="Trascina qui la fattura Europcar del mese"');
    expect(pagina("vehicles/aggiorna/FatturaMese.tsx")).toContain('id="fattura-mese"');
  });
});

describe("file elaborati: cosa si perde su un mese che il sito ha già", () => {
  it("solo per il Telepass, e solo se il sito ha la divisione", () => {
    expect(cosaSiPerde("TELEPASS", { divisa: true })).toContain("pedaggi e Area C");
    expect(cosaSiPerde("TELEPASS", { divisa: false })).toBeNull();
    expect(cosaSiPerde("TELEPASS", null)).toBeNull();
    expect(cosaSiPerde("Q8", { divisa: true })).toBeNull();
  });
});

describe("officine: prima N, adesso M", () => {
  it("dice quanti centri c'erano e quanti ce ne saranno, e avvisa se sono molti meno", () => {
    expect(confrontoCentri(1200, 1210)).toEqual({ testo: "Prima 1.200 centri, adesso 1.210: l'elenco di prima viene sostituito per intero.", guarda: false });
    expect(confrontoCentri(1200, 300)).toMatchObject({ guarda: true, testo: expect.stringContaining("parecchi in meno") });
    expect(confrontoCentri(0, 300)).toMatchObject({ guarda: false, testo: expect.stringContaining("non ce n'è nessuno") });
  });
  it("la sezione chiusa dei filtri dice quali sono accesi", () => {
    expect(filtriAccesi(DEFAULT_FILTRI)).toBe("Accesi ora: Officina");
    expect(filtriAccesi(EMPTY_FILTRI)).toContain("Nessun filtro");
    expect(filtriAccesi({ ...EMPTY_FILTRI, provincia: ["A", "B", "C", "D", "E"] })).toBe("Accesi ora: Provincia: A, B, C e altri 2");
  });
  it("si apre da sola solo con un filtro che non si vede già in testa", () => {
    expect(altriFiltri(DEFAULT_FILTRI)).toBe(false);
    expect(altriFiltri({ ...DEFAULT_FILTRI, provincia: ["Bologna"] })).toBe(false);
    expect(altriFiltri({ ...DEFAULT_FILTRI, carrozzeria: true })).toBe(true);
  });
});

describe("le zone in fondo dove la pagina si apre per leggere", () => {
  it("il caricamento viene dopo i numeri e dopo l'elenco, mai dentro una sezione chiusa", () => {
    const hr = pagina("personale-buste/anagrafica/page.tsx");
    expect(hr.indexOf("<CaricaHr />")).toBeGreaterThan(hr.indexOf("Nessuna persona."));
    // la zona è in fondo: chi arriva da Carica un file o dalla testa della pagina ci va dritto
    expect(DESTINAZIONI.leogruppo.href).toBe("/personale-buste/anagrafica#carica");
    expect(hr).toContain('href="#carica"');
    const std = pagina("personale-buste/Somministrati.tsx");
    expect(std.indexOf("<Dropzone")).toBeGreaterThan(std.indexOf('id="std-elenco"'));
    expect(std).toContain('id="std-carica"'); expect(std).not.toContain("<Esplodi");
    const officine = pagina("officine/page.tsx");
    expect(officine.lastIndexOf("{carica}")).toBeGreaterThan(officine.indexOf("<OfficineExplorer"));
    const ordini = pagina("orders/page.tsx");
    expect(ordini.lastIndexOf("{carica}")).toBeGreaterThan(ordini.lastIndexOf("</Esplodi>"));
    for (const p of [officine, ordini]) expect(p).not.toContain("pulsante in alto");
  });
  it("lo storico delle fatture è una sezione a parte, con la sua zona e il suo titolo", () => {
    const s = pagina("fatture-amazon/allinea/AllineaClient.tsx");
    expect(s).toContain('<Esplodi id="storico"');
    expect([...s.matchAll(/<Dropzone[^>]*titolo="([^"]+)"/g)].map((m) => m[1])).toEqual(["Trascina qui il file AGGREGATO", "File AGGREGATO per lo storico"]);
  });
});

describe("un file letto senza niente da salvare", () => {
  it("si vede lo stesso, ma non dice «non ancora salvato» e non ferma chi esce", () => {
    expect(pagina("fatture-amazon/rimborsi/consuntivo/ConsuntivoClient.tsx")).toContain("useDaConfermare<HTMLElement>(!!file && salvabile, !!file)");
    expect(pagina("costi/parametri/MogClient.tsx")).toContain("useDaConfermare<HTMLDivElement>(validi.length > 0, !!dati)");
    expect(pagina("portali/PortaliClient.tsx")).toContain("useDaConfermare<HTMLDivElement>(salvabile, !!attesa)");
  });
});
