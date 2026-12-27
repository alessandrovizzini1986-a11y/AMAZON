import { mandatiInTempo } from "@/domain/gls/penali";
import { describe, expect, it } from "vitest";
import { GRUPPI_MATTINA, INIZIO_MATTINA, ancoraAperte, righeLette, conDeposito, risolta, spuntato, controSolito, cosaManca, daChiudere, giornataVuota, giornoFerme, mancanti, messaggioSede, palmariSotto, primaCosa, chiedeQualcosa, statoGiorno, type RigaAperta, type Situazione } from "@/domain/gls/mattina";
import { vuoleGiacenza, vuoleNap } from "@/domain/gls/motivi";
import { aperteDi } from "@/domain/gls/righeAperte";
import { readFileSync } from "node:fs";
import { REGOLE_DELLA_FAMIGLIA, REGOLE_DEL_GRUPPO, REGOLE_GLS, regole, regoleDellaCausale } from "@/content/regoleGls";
import { FAMIGLIE } from "@/domain/gls/penali";
import { slugify } from "@/lib/vademecum";
import { CORSO_PENALI_GLS as penaliGls } from "@/content/corsi/penaliGls";
import { diversi, frasePenali, pct, rispostaMattina, tesseraGiorno, tesseraMese } from "@/app/(app)/gls/mattina/sintesi";
import { percorsoMattinaGls } from "@/domain/percorsi/percorso";

const riga = (x: Partial<RigaAperta>): RigaAperta => ({ data: "2026-12-22", genere: "CONSEGNA", riga: 1, chiave: "E3 100000001", pda: 101, zona: null, motivo: "senzaMotivo", giacenza: false, ora: null, rivista: null, rivistaFatto: null, ...x });
const zero = { ritiri: 0, nap: 0, giacenze: 0, consegne: 0, ferme: 0 };
const sit = (x: Partial<Situazione> = {}): Situazione => ({ data: "2026-12-29", mancano: [], affidate: 100, consegnate: 90, aperte: zero, ...x });

describe("cosa resta da chiudere", () => {
  it("la giacenza si chiede per gli esiti elencati dalla procedura PO.11", () => {
    for (const t of ["RIFIUTATO", "ASSENTE AL SECONDO PASSAGGIO", "sconosciuto / indirizzo errato ", "IMPORTO NON DISPONIBILE 2' PASSAGG", "CHIUSO PER FERIE", "RICHIESTO FERMO DEPOSITO"]) expect(vuoleGiacenza(t), t).toBe(true);
    for (const t of ["ASSENTE AL PRIMO PASSAGGIO", "EXCHANGE NON EFFETTUABILE", "IMPORTO NON DISPONIBILE 1' PASSAGG", "", "ROSSI"]) expect(vuoleGiacenza(t), t).toBe(false);
  });
  it("il foglio firmato serve per i codici della tabella IO.40, non per gli altri", () => {
    for (const c of ["01", "03", "09", "15", "16", "17", "21"]) expect(vuoleNap("N", c), c).toBe(true);
    for (const c of ["02", "04", "06", "08", "10", "14", "18", "20"]) expect(vuoleNap("N", c), c).toBe(false);
    expect(vuoleNap("", "03")).toBe(false); expect(vuoleNap("S", "03")).toBe(false);
  });
  it("ogni riga va nel suo gruppo; il «niente da ritirare» chiede il foglio firmato, non l'esito", () => {
    const r = [riga({}), riga({ riga: 2, motivo: "rifiutato", giacenza: true }), riga({ riga: 3, motivo: "assente1" }), riga({ riga: 4, genere: "RITIRO", motivo: "senzaEsito", pda: null, zona: "B1" }), riga({ riga: 5, genere: "RITIRO", motivo: "niente", pda: null, zona: "B2" }), riga({ riga: 6, data: "2026-12-21" })];
    const d = daChiudere("2026-12-22", r, []);
    expect(Object.fromEntries(Object.entries(d).map(([k, v]) => [k, v.map((x) => x.riga)]))).toEqual({ ritiri: [4], nap: [5], giacenze: [2], consegne: [1], ferme: [] });
  });
  it("ferma = non riuscita tre stampe prima e mai più uscita fino a quel giorno; chi aspetta il cliente non conta", () => {
    const stampe = ["2026-12-15", "2026-12-16", "2026-12-17", "2026-12-18", "2026-12-21", "2026-12-22"];
    expect(giornoFerme("2026-12-22", stampe)).toBe("2026-12-17");
    expect(giornoFerme("2026-12-22", ["2026-12-01", "2026-12-18", "2026-12-21"])).toBeNull();
    expect(giornoFerme("2026-12-22", ["2026-12-21"])).toBeNull();
    const v = [riga({ data: "2026-12-17", motivo: "assente1" }), riga({ data: "2026-12-17", riga: 2, motivo: "assente1", rivista: "2026-12-21" }), riga({ data: "2026-12-17", riga: 3, motivo: "assente1", rivista: "2026-12-23" }), riga({ data: "2026-12-17", riga: 4, motivo: "fermo" }), riga({ data: "2026-12-17", riga: 5, motivo: "rifiutato", giacenza: true })];
    expect(daChiudere("2026-12-22", [], v).ferme.map((x) => x.riga)).toEqual([1, 3]);
  });
});

describe("quello che si è già risolto non si chiede a nessuno", () => {
  it("fuori le righe consegnate dopo; il foglio firmato di un ritiro a vuoto serve lo stesso; null resta null", () => {
    const v = (rivistaFatto: boolean) => riga({ rivista: "2026-12-23", rivistaFatto });
    // ricomparire e non riuscire di nuovo non è «risolto», tranne per le ferme: quelle dovevano solo ripartire
    expect(risolta(v(true), "consegne")).toBe(true); expect(risolta(v(false), "consegne")).toBe(false); expect(risolta(v(false), "ritiri")).toBe(false); expect(risolta(v(false), "ferme")).toBe(true); expect(risolta(v(true), "nap")).toBe(false);
    const a = ancoraAperte({ ritiri: null, nap: [], giacenze: [riga({ rivista: "2026-12-23", rivistaFatto: true }), riga({ riga: 2 })], consegne: [], ferme: null });
    expect(a.giacenze!.map((x) => x.riga)).toEqual([2]); expect(a.ritiri).toBeNull(); expect(a.ferme).toBeNull();
  });
  it("una stampa nuova rimette in discussione solo se porta qualcosa da chiudere", () => {
    expect(chiedeQualcosa(riga({ motivo: "assente1" }))).toBe(false); expect(chiedeQualcosa(riga({ motivo: "rifiutato", giacenza: true }))).toBe(true); expect(chiedeQualcosa(riga({}))).toBe(true); expect(chiedeQualcosa(riga({ genere: "RITIRO", motivo: "niente" }))).toBe(true);
  });
  it("la spunta vale per le righe che c'erano: con più righe, o con un'altra stampa, si ricontrolla", () => {
    const s = { aperte: { ...zero, giacenze: 3 }, stampe: { CONSEGNA: "f1", RITIRO: null } }, f = (x: object) => ({ fatti: { giacenze: { da: "x", il: "y", ...x } } });
    expect(spuntato(s, f({ quante: 3, file: "f1" }), "giacenze")).toBe(true); expect(spuntato(s, f({ quante: 2, file: "f1" }), "giacenze")).toBe(false); expect(spuntato(s, f({ quante: 3, file: "f0" }), "giacenze")).toBe(false); expect(spuntato(s, { fatti: {} }, "giacenze")).toBe(false);
  });
});

describe("resa e palmari", () => {
  it("la resa del contratto conta la merce rimasta in deposito, solo nei giorni che hanno il report", () => {
    const c = conDeposito([{ affidate: 100, consegnate: 90, deposito: 20 }, { affidate: 100, consegnate: 95, deposito: null }])!;
    expect(c).toEqual({ resa: 0.75, giorni: 1, su: 2, consegnate: 90, totale: 120 }); expect(conDeposito([{ affidate: 100, consegnate: 90, deposito: null }])).toBeNull();
    // 96% dei pacchi usciti, ma il deposito è pieno: serve lo stesso una causa
    expect(cosaManca(sit({ consegnate: 96, deposito: 480 }), { ...giornataVuota("2026-12-29"), tempo: 0 }).map((m) => m.passo)).toEqual([3]);
  });
  it("quante ne mancavano: intere, mai sotto zero, senza errori di virgola", () => {
    expect(mancanti(4309, 3861, 0.95)).toBe(233); expect(mancanti(100, 95, 0.95)).toBe(0); expect(mancanti(1000, 919, 0.92)).toBe(1); expect(mancanti(0, 0, 0.95)).toBe(0);
  });
  it("un palmare si giudica contro il suo solito, con abbastanza pacchi e abbastanza stampe", () => {
    const prima = [1, 2, 3, 4, 5].flatMap(() => [{ pda: 1, esiti: 50, consegnate: 45 }, { pda: 2, esiti: 50, consegnate: 45 }, { pda: 3, esiti: 50, consegnate: 45 }]);
    const p = palmariSotto([{ pda: 1, esiti: 60, consegnate: 30 }, { pda: 2, esiti: 60, consegnate: 50 }, { pda: 3, esiti: 10, consegnate: 0 }, { pda: 4, esiti: 60, consegnate: 0 }], prima);
    expect(p).toEqual([{ pda: 1, esiti: 60, consegnate: 30, resa: 0.5, solita: 0.9, perse: 24 }]);
  });
  it("il solito è la mediana, e senza storia non si dice niente", () => {
    expect(controSolito(130, [100, 100, 100, 900, 100])).toEqual({ valore: 130, solito: 100, diverso: "su" });
    expect(controSolito(110, [100, 100, 100, 100, 100])?.diverso).toBeNull();
    expect(controSolito(7, [6, 5, 6, 6, 6])?.diverso).toBeNull(); expect(controSolito(5, [1, 2])).toEqual({ valore: 5, solito: null, diverso: null }); expect(controSolito(null, [1, 2, 3, 4, 5])).toBeNull();
  });
  it("le frasi: nessuna promessa quando il dato manca", () => {
    const x = { data: "2026-12-22", chiusa: false, manca: [{ passo: 1 as const, a: "passo-1", testo: "x" }], conDeposito: null };
    expect(rispostaMattina({ ...x, affidate: null, consegnate: null }).testo).toContain("non la so ancora");
    expect(rispostaMattina({ ...x, affidate: 100, consegnate: 90 }).testo).toBe("Martedì 22 dicembre: consegnati 90,0% dei pacchi usciti. Resta una cosa da fare.");
    const c = conDeposito([{ affidate: 100, consegnate: 90, deposito: 20 }]);
    expect(rispostaMattina({ ...x, affidate: 100, consegnate: 90, conDeposito: c }).testo).toBe("Martedì 22 dicembre: resa circa 75,0%, sotto il 95% del contratto. Resta una cosa da fare.");
    expect(rispostaMattina({ ...x, fermo: true, affidate: 0, consegnate: 0 }).testo).toContain("GLS non è uscita"); expect(pct(null)).toBe("—");
    // in grande la resa del contratto, se si può stimare; altrimenti quella dei pacchi usciti, e si dice
    expect(tesseraGiorno({ affidate: 100, consegnate: 90, deposito: 20, c })).toEqual({ grande: "≈ 75,0%", tono: "", righe: ["90 consegnati su 100 usciti con gli autisti, più 20 rimasti in deposito.", "Per il 95% del contratto ne servivano altri 24."] });
    expect(tesseraGiorno({ affidate: 100, consegnate: 90, deposito: null, c: null })).toMatchObject({ grande: "90,0%" }); expect(tesseraGiorno({ affidate: 100, consegnate: 90, deposito: null, c: null }).righe[1]).toContain("non la so");
    const m = (mese: string, consegnate: number, giorni = 2) => tesseraMese({ mese, affidate: 900, consegnate, senzaMandato: 0, c: { resa: consegnate / 1000, giorni, su: 2, consegnate, totale: 1000 } });
    expect(m("2026-12", 880)).toMatchObject({ grande: "≈ 88,0%", tono: "danger" }); expect(m("2026-12", 880).righe[0]).toBe("4,0 punti sotto il 92%: se il mese finisce così GLS può toglierci circa 3,2% del fatturato.");
    expect(m("2026-09", 880).tono).toBe(""); expect(m("2026-12", 930).righe[0]).toBe("Il contratto chiede il 95%."); expect(m("2026-12", 960).righe[0]).toContain("Sopra il 95%"); expect(m("2026-12", 960, 1).righe.at(-1)).toContain("Non è tutto il mese");
    expect(tesseraMese({ mese: "2026-12", affidate: 100, consegnate: 90, senzaMandato: 0, c: null }).righe[1]).toContain("non la so");
    expect(frasePenali({ daContestare: 0, entro: null, senzaProva: 2 }).fatto).toBe(false); expect(frasePenali({ daContestare: 1, entro: "2026-12-30", senzaProva: 0 }).testo).toBe("Una penale non torna con i nostri file: contestala entro il 30/12."); expect(frasePenali({ daContestare: 0, entro: null, senzaProva: 0 }).fatto).toBe(true);
    expect(diversi([{ nome: "Rotte", c: { valore: 90, solito: 70, diverso: "su" } }, { nome: "Pacchi affidati", c: { valore: 4000, solito: 4100, diverso: null } }])).toEqual({ fuori: ["Rotte: 90, di solito 70"], dentro: ["pacchi affidati 4.000"], senza: [] });
  });
});

describe("la giornata si chiude solo quando non manca niente", () => {
  const g = giornataVuota("2026-12-29"), testi = (s: Situazione, x = g) => cosaManca(s, x).map((m) => `${m.passo} ${m.testo}`);
  it("i file prima di tutto, e senza mandato non si chiede altro", () => {
    expect(testi(sit({ mancano: ["Mandato"], affidate: null, consegnate: null }))).toEqual(["1 Carica i file che mancano: Mandato"]);
    expect(testi(sit({ affidate: null, consegnate: null }))).toHaveLength(1);
    // segnato «non c'è»: la resa non si saprà mai, ma il resto si controlla e la giornata si chiude
    expect(testi(sit({ affidate: null, consegnate: null, senzaMandato: true }), { ...g, tempo: 0 })).toEqual([]);
  });
  it("sotto il 95% serve una causa; sopra no; i servizi a tempo si chiedono sempre, e zero è una risposta", () => {
    expect(testi(sit())).toEqual([expect.stringContaining("2 Scrivi quanti servizi"), expect.stringContaining("3 Scegli almeno una causa")]);
    // tre servizi non riusciti senza una risposta non sono «fatto»
    expect(testi(sit({ consegnate: 96 }), { ...g, tempo: 3 })).toEqual([expect.stringContaining("2 Scrivi cosa ha risposto")]); expect(testi(sit({ consegnate: 96 }), { ...g, tempo: 3, risposta: "due Exchange" })).toEqual([]);
    expect(testi(sit({ consegnate: 96 }), { ...g, tempo: 0 })).toEqual([]);
  });
  it("una causa non nostra vuole il ticket, o la scelta di dirlo; «Altro» vuole una frase", () => {
    const x = { ...g, tempo: 0, cause: ["linea"] };
    expect(testi(sit(), x)).toEqual([expect.stringContaining("numero del ticket")]);
    expect(testi(sit(), { ...x, ticket: "INC1" })).toEqual([]); expect(testi(sit(), { ...x, senzaTicket: true })).toEqual([]);
    expect(testi(sit(), { ...g, tempo: 0, cause: ["altro"] })).toHaveLength(1);
  });
  it("ogni gruppo con delle righe vuole la sua spunta; un dato che manca non si spunta, una stampa non letta ferma", () => {
    const s = sit({ consegnate: 99, aperte: { ...zero, nap: 3, ferme: null } });
    expect(testi(s, { ...g, tempo: 0 })).toEqual([expect.stringContaining("Ritiri a vuoto: serve il foglio firmato: 3")]);
    expect(testi(s, { ...g, tempo: 0, fatti: { nap: { da: "x", il: "y" } } })).toEqual([]);
    expect(testi({ ...s, nonLette: true }, { ...g, tempo: 0, fatti: { nap: { da: "x", il: "y" } } })).toHaveLength(1);
  });
  it("la prima cosa è il messaggio alla sede, finché nessuno l'ha sentita", () => {
    const m = cosaManca(sit({ aperte: { ...zero, ritiri: 2 } }), g); expect(primaCosa(m, g)).toMatchObject({ a: "passo-2", testo: "Manda il messaggio alla sede" });
    expect(primaCosa(m, { ...g, tempo: 0 })).toMatchObject({ a: "g-ritiri", testo: "Ritiri da chiarire: 2" }); expect(primaCosa([], g)).toBeNull();
  });
  it("i giorni prima dell'inizio non risultano da fare", () => {
    expect(statoGiorno("2026-12-22", [], false)).toBe("prima"); expect(statoGiorno(INIZIO_MATTINA, [], false)).toBe("pronta"); expect(statoGiorno(INIZIO_MATTINA, ["Log"], false)).toBe("file"); expect(statoGiorno("2026-12-22", ["Log"], true)).toBe("chiusa");
    expect(percorsoMattinaGls({ aperte: ["2026-12-30", "2026-12-29"] }).passi[0]).toMatchObject({ titolo: "Controlla e chiudi il 29/12", href: "/gls/mattina?giorno=2026-12-29", nota: "e un altro, fino al 30/12" });
  });
});

describe("il messaggio per la sede", () => {
  const vuoto = { ritiri: [], nap: [], giacenze: [], consegne: [], ferme: [] };
  const m = (gruppi: Parameters<typeof messaggioSede>[0]["gruppi"], x: Partial<Parameters<typeof messaggioSede>[0]> = {}) => messaggioSede({ giorno: "2026-12-22", gruppi, s: { aperte: Object.fromEntries(Object.entries(gruppi).map(([k, v]) => [k, v?.length ?? null])) as Situazione["aperte"], affidate: null, consegnate: null }, g: { fatti: {}, tempo: 0 }, palmari: null, quasi: null, recente: true, ...x });
  it("tutti i numeri, raccolti per palmare: niente sparisce senza dirlo", () => {
    const t = m({ ...vuoto, giacenze: [riga({ motivo: "rifiutato", giacenza: true })], consegne: Array.from({ length: 30 }, (_, i) => riga({ riga: i, chiave: `E3 ${200000000 + i}`, pda: 100 + (i % 3) })) });
    expect(t).toContain("- palmare 101: E3 100000001"); for (let i = 0; i < 30; i++) expect(t).toContain(String(200000000 + i)); expect(t).not.toContain("Exchange");
    const tanti = m({ ...vuoto, consegne: Array.from({ length: 400 }, (_, i) => riga({ riga: i, chiave: `E3 ${i}`, pda: i % 40 })) });
    expect(tanti).toContain("*Consegne non riuscite da spiegare: 400*"); expect(tanti).toContain("- e altre 100 in altri 10 posti");
  });
  it("una stampa che manca non diventa mai «niente da chiudere»", () => {
    const t = m({ ritiri: null, nap: null, giacenze: null, consegne: null, ferme: null }); expect(t).toContain("Non ho potuto guardare"); expect(t).not.toContain("non c'è niente da chiudere");
    expect(m({ ...vuoto, ritiri: null })).toContain("ritiri da chiarire");
  });
  it("chiede il perché, dice com'è andata e chi è sotto; un gruppo spuntato non si richiede", () => {
    const t = m(vuoto, { s: { aperte: zero, affidate: 4309, consegnate: 4021 }, palmari: [{ pda: 205, esiti: 60, consegnate: 30 }], quasi: 7 });
    expect(t).toContain("*Consegnati 4.021 su 4.309.* Molto sotto il solito: palmare 205 (30 su 60)."); expect(t).toContain("Perché è andata così?"); expect(t).toContain("Al secondo giorno senza uscire: 7"); expect(t).toContain("FIFO ALERT = SI"); expect(t).toContain("Fatele uscire oggi");
    // recuperando un giorno vecchio «oggi» e «ieri» sarebbero sbagliati
    const vecchio = m(vuoto, { quasi: 7, recente: false, g: { fatti: {}, tempo: null } }); expect(vecchio).toContain("Da allora non le vedo più uscite"); expect(vecchio).not.toMatch(/ieri|Fatele uscire oggi, prima/);
    expect(m({ ...vuoto, ritiri: [riga({ genere: "RITIRO", motivo: "distribuzione", zona: "B1" })] })).toContain("numero del ticket ServiceNow");
    expect(m({ ...vuoto, nap: [riga({ genere: "RITIRO", motivo: "niente" })] }, { g: { fatti: { nap: { da: "x", il: "y" } }, tempo: null } })).not.toContain("NAP");
  });
});

describe("le regole citate sono vere e portano da qualche parte", () => {
  const cifre = (t: string) => [...t.matchAll(/(\d+(?:,\d+)?) ?€|€ ?(\d+(?:,\d+)?)/g)].map((m) => Number((m[1] ?? m[2]).replace(",", ".")));
  it("ogni importo scritto accanto a un gruppo sta nel testo di una regola citata lì", () => {
    for (const x of GRUPPI_MATTINA) { const dette = cifre(x.costa), citate = new Set(regole(REGOLE_DEL_GRUPPO[x.id]).flatMap((r) => cifre(r.testo))); expect(dette.length, x.id).toBeGreaterThan(0); for (const e of dette) expect(citate.has(e), `${x.id}: ${e} €`).toBe(true); }
  });
  it("ogni regola dice documento e punto; la lezione e il punto delle istruzioni esistono", () => {
    const v = readFileSync("content/vademecum/21-penali-gls.md", "utf8"), ancore = new Set([...v.matchAll(/^#{2,3} (.+)$/gm)].map((m) => slugify(m[1])));
    for (const r of Object.values(REGOLE_GLS)) {
      expect(r.documento.length > 5 && r.dove.length > 5 && r.testo.length > 25, r.id).toBe(true);
      expect(penaliGls.lezioni.some((l) => r.lezione === `/corsi/penali-gls/${l.slug}`), r.lezione).toBe(true); expect(ancore.has(r.istruzioni.split("#")[1]), r.istruzioni).toBe(true);
    }
    expect(regoleDellaCausale("SMARRIMENTO IN DISTRIBUZIONE")).toEqual(["op29"]); expect(regoleDellaCausale("FURTO IN DISTRIBUZIONE")).toEqual(["op28"]); expect(regoleDellaCausale("PRATICHE OPS")).toEqual([]);
    for (const f of Object.keys(FAMIGLIE)) expect(REGOLE_DELLA_FAMIGLIA, f).toHaveProperty(f);
  });
});

describe("dalle stampe alle righe aperte (dati inventati)", () => {
  const T = "--- --------- ----------- -------------------- -------------------- ----------- - ------ ---- ----------------------------------------";
  const c = (sped: string, s: string, giac: string, esito: string, ora: string) => `E3  ${sped.padEnd(10)}${"X".repeat(11)} ${"NOME FINTO".padEnd(20)} ${"VIA FINTA".padEnd(20)} ${" ".repeat(11)} ${s} ${giac.padEnd(6)} ${" ".repeat(4)} ${esito.padEnd(35)}${ora}`;
  const file = new TextEncoder().encode(["Stampa PDX Autista", " Autista:  101 FINTO   Consegne del: 22/12/26", T, c("100000001", "S", "", "FIRMA FINTA", "10:00"), c("100000002", "N", "", "RIFIUTATO", "10:05"), c("100000003", "N", "123456", "RIFIUTATO", "10:06"), c("100000004", "N", "", "SPEDIZIONE NON CONSEGNATA", "11:00")].join("\n"));
  it("restano le non riuscite senza giacenza, e si sa quali numeri si sono visti", () => {
    const a = aperteDi(file, "CONSEGNE")!;
    expect(a.righe.map((r) => [r.chiave, r.motivo, r.giacenza, r.pda])).toEqual([["E3 100000002", "rifiutato", true, 101], ["E3 100000004", "senzaMotivo", false, 101]]);
    expect(a.inGiacenza).toBeInstanceOf(Set); expect([...a.viste]).toEqual([["E3 100000001", true], ["E3 100000002", false], ["E3 100000003", false], ["E3 100000004", false]]);
    expect(JSON.stringify(a.righe)).not.toMatch(/FINT/);
  });
});

describe("una riga ricomparsa due volte", () => {
  const r = (x: object) => ({ genere: "CONSEGNA" as const, motivo: "senzaMotivo", rivista: "2026-12-15", rivistaFatto: false, riuscitaIl: null, giacenzaIl: null, ...x });
  it("non riuscita al primo ritorno ma consegnata dopo è a posto; una giacenza lo è anche quando compare il suo numero", () => {
    expect(risolta(r({}), "consegne")).toBe(false); expect(risolta(r({ riuscitaIl: "2026-12-17" }), "consegne")).toBe(true); expect(risolta(r({ riuscitaIl: "2026-12-17" }), "ritiri")).toBe(true);
    expect(risolta(r({ giacenzaIl: "2026-12-15" }), "giacenze")).toBe(true); expect(risolta(r({ giacenzaIl: "2026-12-15" }), "consegne")).toBe(false); expect(risolta(r({ riuscitaIl: "2026-12-17" }), "nap")).toBe(false);
  });
  it("una stampa senza le sue righe non è letta: vale solo se la stampa dice che non ce ne sono", () => {
    expect(righeLette([], "a", true)).toBe(false); expect(righeLette([], "a", false)).toBe(true); expect(righeLette([{ fileId: "a" }], "a", true)).toBe(true); expect(righeLette([{ fileId: "vecchia" }], "a", true)).toBe(false);
  });
});
it("a gennaio le penali di dicembre si contestano ancora", () => { expect(mandatiInTempo("2027-01-07")).toEqual(["2027-01", "2026-12"]); expect(mandatiInTempo("2026-12-30")).toEqual(["2026-12", "2026-11"]); expect(mandatiInTempo("2026-12-31")).toEqual(["2026-12"]); });
