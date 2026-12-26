import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { tracciaVerificaGls, type LettoVerificaGls } from "@/app/(app)/presenze/gls/sintesi";
import { bustaStimata } from "@/domain/gls/costo";
import { fraseInvio } from "@/app/(app)/presenze/fine-mese/sintesi";
import { corso } from "@/content/corsi";
import { festiviAnno } from "@/domain/costi/festivi";
import { rispostaDaFare } from "@/app/(app)/home/sintesi";
import { erroreMeseLavoro, foglioMeta, NON_SO, stessaTraccia, type PassoSaputo, type StatoLavoro, statoInvii, verificaGlsFatta, zucchettiGlsFatto, type RigaLavoro } from "@/domain/percorsi/lavori";
import { completato, cosaResta, daFare, percorsoGls, percorsoMetaMese, percorsoPresenze, prossimo } from "@/domain/percorsi/percorso";
import { statoOreSalvate } from "@/domain/presenze/oreSalvate";
import { metaMeseAperta } from "@/domain/presenze/scadenzeOperations";
import { verificheSalvate } from "@/domain/presenze/verificheSalvate";
import { can } from "@/lib/rbac";

const s = (p: { passi: { id: string; stato: string }[] } | null) => p?.passi.map((x) => `${x.id}:${x.stato}`).join(" ");
const passo = (p: { passi: { id: string; nota?: string; href?: string; titolo: string }[] } | null, id: string) => p!.passi.find((x) => x.id === id)!;
const leggi = (f: string) => readFileSync(f, "utf8");
/** un passo di cui il sito sa qualcosa */
const sa = (x: StatoLavoro): PassoSaputo => { if (x === NON_SO) throw new Error("non lo sa"); return x; };
/** il corpo di una funzione esportata */
const corpo = (file: string, nome: string) => { const t = leggi(file); return t.slice(t.indexOf(`export async function ${nome}`)).split("\nexport ")[0]; };

describe("il mese di GLS in fila", () => {
  const festivi = festiviAnno(2031);
  // marzo 2031 finisce di lunedì
  const riga = (il: string, meta: object = {}): RigaLavoro => ({ il, meta });
  const verifica = (il: string, x: { finoA?: string; righe?: number; badgebox?: number; senzaLog?: number; giri?: boolean; malattie?: boolean; orario?: boolean } = {}) => riga(il, { mese: "2031-03", finoA: x.finoA ?? "2031-03-31", righe: x.righe ?? 0, persone: 0, badgebox: x.badgebox ?? 0, senzaLog: x.senzaLog ?? 0, controlli: { giri: x.giri ?? true, malattie: x.malattie ?? true, timbrature: false, orario: x.orario ?? false } });
  const V = { mese: "2031-03", festivi, daQuando: "2031-01-10" };

  it("la verifica conta se arriva in fondo al mese e ha potuto guardare chi era in giro; le righe restano dette", () => {
    expect(verificaGlsFatta({ ...V, verifiche: [verifica("2031-04-02", { righe: 12 }), verifica("2031-04-03", { righe: 3 })] })).toEqual({ fatto: true, nota: "l'ultima il 03/04/2031", resta: "3 righe da guardare nella verifica delle presenze GLS del 03/04" });
    expect(sa(verificaGlsFatta({ ...V, verifiche: [verifica("2031-04-03")] })).resta).toBeUndefined();
    expect(verificaGlsFatta({ ...V, verifiche: [verifica("2031-03-19", { finoA: "2031-03-18" })] })).toEqual({ fatto: false, nota: "l'ultima arriva al 18/03" });
    expect(verificaGlsFatta({ ...V, verifiche: [verifica("2031-04-02", { giri: false })] })).toMatchObject({ fatto: false, nota: expect.stringContaining("manca il log") });
    // una verifica intera resta fatta anche se dopo se ne riapre una più corta
    expect(sa(verificaGlsFatta({ ...V, verifiche: [verifica("2031-04-05", { finoA: "2031-03-10" }), verifica("2031-04-02")] })).fatto).toBe(true);
    // a dicembre bastano le presenze fino all'ultimo giorno lavorativo: il 31 è semifestivo
    expect(sa(verificaGlsFatta({ ...V, mese: "2031-12", verifiche: [riga("2032-01-02", { finoA: "2031-12-30", controlli: { giri: true } })] })).fatto).toBe(true);
  });
  it("i giorni senza log in mezzo al mese e le malattie non giudicate non fermano il passo, ma restano detti", () => {
    const di = (x: Parameters<typeof verifica>[1]) => sa(verificaGlsFatta({ ...V, verifiche: [verifica("2031-04-03", x)] }));
    expect(di({ senzaLog: 10 })).toMatchObject({ fatto: true, resta: "10 giorni che nel log mancano, in cui non si è guardato chi era in giro" });
    expect(di({ senzaLog: 1 }).resta).toBe("1 giorno che nel log manca, in cui non si è guardato chi era in giro");
    expect(di({ malattie: false })).toMatchObject({ fatto: true, resta: "le malattie, non ancora confrontate tutte con i certificati" });
    expect(di({ righe: 2, malattie: false }).resta).toBe("2 righe da guardare nella verifica delle presenze GLS del 03/04; le malattie, non ancora confrontate tutte con i certificati");
  });
  it("le righe della verifica e le persone della tabella Badgebox si dicono a parte: una persona non è mai una riga", () => {
    const di = (x: Parameters<typeof verifica>[1]) => sa(verificaGlsFatta({ ...V, verifiche: [verifica("2031-04-03", x)] })).resta;
    expect(di({ righe: 3, badgebox: 4 })).toBe("3 righe da guardare nella verifica delle presenze GLS del 03/04; 4 persone da guardare nel controllo Badgebox, fatto il 03/04");
    expect(di({ badgebox: 1 })).toBe("1 persona da guardare nel controllo Badgebox, fatto il 03/04");
    // una riga del registro scritta prima, senza quel conto
    expect(sa(verificaGlsFatta({ ...V, verifiche: [riga("2031-04-03", { finoA: "2031-03-31", righe: 2, controlli: { giri: true, malattie: true } })] })).resta).toBe("2 righe da guardare nella verifica delle presenze GLS del 03/04");
  });
  it("quello che il sito non può sapere non si dice: né fatto né da fare", () => {
    // nessuna riga per nessun mese
    expect([verificaGlsFatta({ ...V, daQuando: null, verifiche: [] }), zucchettiGlsFatto({ mese: "2031-03", zucchetti: [], verifiche: [], daQuando: null })]).toEqual([NON_SO, NON_SO]);
    // la traccia è cominciata dopo: quel mese può essere stato fatto senza lasciarla
    expect(verificaGlsFatta({ ...V, daQuando: "2031-04-02", verifiche: [] })).toBe(NON_SO);
    expect(zucchettiGlsFatto({ mese: "2031-03", zucchetti: [], verifiche: [], daQuando: "2031-03-05" })).toBe(NON_SO);
    // da allora in poi, se non c'è manca davvero
    expect(verificaGlsFatta({ ...V, verifiche: [] })).toEqual({ fatto: false });
    expect(zucchettiGlsFatto({ mese: "2031-03", zucchetti: [], verifiche: [], daQuando: "2031-02-03" })).toEqual({ fatto: false });
  });
  it("lo Zucchetti è compilato se è uscito dal sito, o se la verifica ne ha aperto uno con gli orari", () => {
    expect(zucchettiGlsFatto({ mese: "2031-03", zucchetti: [riga("2031-03-03", { mese: "2031-03" })], verifiche: [], daQuando: "2031-03-03" })).toEqual({ fatto: true, nota: "compilato il 03/03/2031" });
    expect(zucchettiGlsFatto({ mese: "2031-03", zucchetti: [], verifiche: [verifica("2031-03-10", { finoA: "2031-03-09", orario: true })], daQuando: null })).toMatchObject({ fatto: true });
  });

  const SI = { fatto: true };
  const base = { mese: "2031-03", zucchetti: SI, verifica: SI, mandato: { mancano: [], href: "/gls/file?mese=2031-03#manca" }, costi: { il: "2031-04-04", bustaStimata: false }, payroll: { fatto: false, href: "/costi/consuntivo#carica" } };
  it("cinque passi in fila; il payroll è facoltativo e non ferma", () => {
    const p = percorsoGls(base)!;
    expect(s(p)).toBe("zucchetti:fatto verifica:fatto mandato:fatto costi:fatto payroll:facoltativo");
    expect([p.titolo, completato(p), daFare([p])[0].obbligatori]).toEqual(["GLS, marzo 2031", true, 4]);
    // un lavoro da fare si dice con un verbo: al participio («Costi GLS salvati») chi leggeva lo credeva già fatto
    for (const x of p.passi) expect(x.titolo).toMatch(/^(Compila|Verifica|Completa|Salva|Carica) .*marzo 2031/);
    expect(passo(p, "costi")).toMatchObject({ nota: "il 04/04/2031", href: "/costi/gls?mese=2031-03" });
  });
  it("il payroll porta dove lo dice chi legge la pagina: Consuntivo per chi lo apre, che salva Amazon e GLS insieme", () => {
    expect(passo(percorsoGls(base), "payroll").href).toBe("/costi/consuntivo#carica");
    expect(corpo("src/lib/percorsi.ts", "percorsoGlsOra")).toMatch(/puoAprire\(user, "\/costi\/consuntivo"\) \? "\/costi\/consuntivo#carica" : `\/costi\/gls\?mese=\$\{mese\}`/);
  });
  it("costi salvati con la busta stimata e payroll arrivato dopo: il passo resta fatto e dice di salvarli di nuovo", () => {
    const di = (bustaStimata: boolean, fatto: boolean, il: string | null = "2031-04-04") => cosaResta(percorsoGls({ ...base, costi: { il, bustaStimata }, payroll: { fatto, href: "" } })!);
    expect(di(true, true)).toEqual(["i costi GLS di marzo 2031 hanno la busta stimata: adesso le paghe ci sono, vanno salvati di nuovo"]);
    expect([di(true, false), di(false, true), di(true, true, null)]).toEqual([[], [], []]);
    expect(completato(percorsoGls({ ...base, costi: { il: "2031-04-04", bustaStimata: true }, payroll: { fatto: true, href: "" } })!)).toBe(true);
    // la fonte della busta è quella scritta al salvataggio; senza, non si dice niente
    expect(["stima busta dalle presenze", "payroll 03/2031", "", null].map(bustaStimata)).toEqual([true, false, false, false]);
    expect(leggi("src/app/(app)/costi/gls/GlsClient.tsx")).toContain('"stima busta dalle presenze"');
  });
  it("il mandato dice quali giorni mancano; i costi non salvati vengono dopo", () => {
    const p = percorsoGls({ ...base, mandato: { mancano: ["2031-03-20", "2031-03-04"], href: "/costi/gls/mandati#carica" }, costi: { il: null, bustaStimata: false } })!;
    expect(s(p)).toBe("zucchetti:fatto verifica:fatto mandato:ora costi:dopo payroll:facoltativo");
    expect(prossimo(p)).toMatchObject({ nota: "mancano 2 giorni, dal 04/03 al 20/03", href: "/costi/gls/mandati#carica" });
    expect(passo(percorsoGls({ ...base, mandato: { mancano: ["2031-03-20"], href: "" } }), "mandato").nota).toBe("manca il 20/03");
  });
  it("quello che il sito non sa si dice: con il resto fatto il mese non risulta mai «tutto fatto»", () => {
    const p = percorsoGls({ ...base, zucchetti: NON_SO, verifica: NON_SO })!;
    expect(s(p)).toBe("mandato:fatto costi:fatto payroll:facoltativo");
    expect([p.titolo, p.nonSo]).toEqual(["GLS, marzo 2031", "Non so se lo Zucchetti è stato compilato e se le presenze sono state verificate."]);
    expect([completato(p), prossimo(p)]).toEqual([false, null]);
    expect(daFare([p])[0]).toMatchObject({ completo: false, prossimo: null, nonSo: p.nonSo });
    const q = percorsoGls({ ...base, zucchetti: NON_SO })!;
    expect([completato(q), q.nonSo]).toEqual([false, "Non so se lo Zucchetti è stato compilato."]);
    expect(percorsoGls(base)!.nonSo).toBeUndefined();
    // la fascia lo scrive sempre e in quel caso non dice «tutto fatto»; in Da fare sta a parte dai lavori fatti
    expect(leggi("src/components/Percorso.tsx")).toMatch(/p\.nonSo \? <span>I passi che vedo sono fatti\.<\/span> : <span className="text-ok">/);
    expect(leggi("src/app/(app)/home/page.tsx")).toContain("incerti.map(");
    const frase = (incerti: string[]) => rispostaDaFare({ lavoriAperti: 0, lavoriNonLetti: false, resta: false, avvisiUrgenti: 0, incerti }).map((x) => x.testo).join("");
    expect([frase([]), frase([p.titolo])]).toEqual(["Nessun lavoro aperto.", "Non so dirti se è tutto fatto: GLS, marzo 2031."]);
  });
  it("solo i passi delle pagine che si aprono: il titolo nomina solo quella parte, e senza passi non c'è la fascia", () => {
    const mandato = percorsoGls({ ...base, zucchetti: null, verifica: null, costi: null, payroll: null })!;
    expect([s(mandato), mandato.titolo]).toEqual(["mandato:fatto", "Mandato GLS di marzo 2031"]);
    expect(percorsoGls({ ...base, zucchetti: null, verifica: null })!.titolo).toBe("Mandato e costi GLS di marzo 2031");
    expect(percorsoGls({ ...base, mandato: null, costi: null, payroll: null })!.titolo).toBe("Presenze GLS di marzo 2031");
    expect(percorsoGls({ mese: "2031-03", zucchetti: null, verifica: null, mandato: null, costi: null, payroll: null })).toBeNull();
    expect(cosaResta(percorsoGls({ ...base, verifica: { fatto: true, resta: "3 righe da guardare" } })!)).toEqual(["3 righe da guardare"]);
    const t = corpo("src/lib/percorsi.ts", "percorsoGlsOra");
    for (const x of ['puoAprire(user, "/presenze/gls")', 'puoAprire(user, "/costi/gls")', "puoCaricareGls(user)", 'puoAprire(user, "/costi/gls/mandati")', "return undefined"]) expect(t).toContain(x);
  });
  it("la fascia sta nelle pagine di GLS in cui si fa quel lavoro, una volta sola, e in Da fare", () => {
    for (const d of ["gls", "costi/gls", "presenze/gls"]) expect(leggi(`src/app/(app)/${d}/layout.tsx`).match(/<PercorsoGls \/>/g)).toHaveLength(1);
    expect(leggi("src/app/(app)/home/page.tsx")).toContain("percorsoGlsOra(user)");
  });
});

describe("quello che resta scritto della verifica delle presenze GLS", () => {
  const letto: LettoVerificaGls = { righe: 4, persone: 3, fino: "2031-03-31", presenzeFinoAl: "2031-03-31", log: { finoAl: "2031-03-31", dopo: [], mancano: [] }, conTimbrature: false, conOrari: true, malattia: { certificatiFinoAl: "2031-04-01", giudicatoFinoAl: "2031-03-31", nonGiudicabili: 0 } };
  it("mese, giorno e conteggi: nessun nome e nessun codice fiscale", () => {
    const t = tracciaVerificaGls("2031-03", letto)!;
    expect(t).toEqual({ mese: "2031-03", finoA: "2031-03-31", righe: 4, persone: 3, badgebox: 0, senzaLog: 0, controlli: { giri: true, malattie: true, timbrature: false, orario: true } });
    // le persone della tabella Badgebox tolgono il «Sì» in testa: restano da guardare anche nella fila di GLS, contate a parte
    const conta = (x: object) => { const y = tracciaVerificaGls("2031-03", { ...letto, ...x })!; return [y.righe, y.badgebox]; };
    expect([conta({ conTimbrature: true, badgebox: 4 }), conta({ conTimbrature: true, badgebox: "no" }), conta({ badgebox: 4 })]).toEqual([[4, 4], [4, 0], [4, 0]]);
    expect(tracciaVerificaGls("2031-03", { ...letto, log: { finoAl: "2031-03-20", dopo: ["2031-03-21"], mancano: [] } })!.controlli.giri).toBe(false);
    expect(tracciaVerificaGls("2031-03", { ...letto, log: null, malattia: "no" })!.controlli).toMatchObject({ giri: false, malattie: false });
    // giorni che nel log mancano in mezzo al mese: si contano
    expect(tracciaVerificaGls("2031-03", { ...letto, log: { finoAl: "2031-03-31", dopo: [], mancano: ["2031-03-12", "2031-03-13"] } })).toMatchObject({ senzaLog: 2, controlli: { giri: true } });
    // certificati che si fermano prima: le malattie non sono tutte giudicate, come dice la pagina
    expect(tracciaVerificaGls("2031-03", { ...letto, malattia: { certificatiFinoAl: "2031-03-20", giudicatoFinoAl: "2031-03-19", nonGiudicabili: 0 } })!.controlli.malattie).toBe(false);
  });
  it("niente finché non c'è una risposta intera", () => {
    expect([tracciaVerificaGls("2031-03", { ...letto, malattia: "attesa" }), tracciaVerificaGls("2031-03", { ...letto, superato: true }), tracciaVerificaGls("2031-03", { ...letto, presenzeFinoAl: null })]).toEqual([null, null, null]);
  });
  it("riaprire la pagina con gli stessi file non scrive un'altra riga", () => {
    const t = tracciaVerificaGls("2031-03", letto)!;
    expect(stessaTraccia({ il: "2031-04-01", meta: JSON.parse(JSON.stringify(t)) }, t)).toBe(true);
    expect(stessaTraccia({ il: "2031-04-01", meta: { ...t, righe: 9 } }, t)).toBe(false);
    expect(stessaTraccia({ il: "2031-04-01", meta: { ...t, senzaLog: 2 } }, t)).toBe(false);
    expect(stessaTraccia({ il: "2031-04-01", meta: { ...t, badgebox: 2 } }, t)).toBe(false);
    expect(stessaTraccia({ il: "2031-04-01", meta: { ...t, controlli: { ...t.controlli, giri: false } } }, t)).toBe(false);
  });
});

describe("stima di metà mese", () => {
  const ST = ["DER1", "DER2", "DLO2"];
  // aprile 2031: il terzo lunedì è il 21
  const Q = metaMeseAperta("2031-04-21")!;
  const v = (stations: string[]) => verificheSalvate([{ salvataIl: "2031-04-21", stations, intere: stations, finoA: "2031-04-20" }], "2031-04", "2031-04-21", Q.finoA);
  const base = { ...Q, stations: ST, verifiche: v(ST), presenzeGls: "2031-04-21", fogli: [] };

  it("si vede dal venerdì prima del terzo lunedì alla fine del mese", () => {
    expect(metaMeseAperta("2031-04-17")).toBeNull();
    expect(metaMeseAperta("2031-04-18")).toEqual({ mese: "2031-04", lunedi: "2031-04-21", finoA: "2031-04-20" });
    expect(metaMeseAperta("2031-04-30")).not.toBeNull();
    expect(metaMeseAperta("2031-05-01")).toBeNull();
    // dicembre 2026: la stima può essere già stata fatta senza lasciare traccia
    expect([metaMeseAperta("2026-12-24"), metaMeseAperta("2027-01-15")?.lunedi]).toEqual([null, "2027-01-18"]);
  });
  it("i quattro passi del vademecum, in fila", () => {
    const p = percorsoMetaMese({ ...base, verifiche: v(["DER1"]), presenzeGls: null })!;
    expect(p.titolo).toBe("Stima di metà mese, lunedì 21 aprile");
    expect(s(p)).toBe("verifica:ora presenze-gls:dopo stima:dopo foglio:dopo");
    expect(passo(p, "verifica")).toMatchObject({ nota: "mancano DER2 e DLO2 fino al 20/04", href: "/presenze/verifica?mese=2031-04" });
    expect(passo(p, "presenze-gls").nota).toBe("non le trovo tra i file che puoi aprire");
    expect(s(percorsoMetaMese(base))).toBe("verifica:fatto presenze-gls:fatto stima:ora foglio:dopo");
  });
  it("la verifica e le presenze GLS devono arrivare a quella domenica, anche se si guarda una settimana dopo", () => {
    expect(verificheSalvate([{ salvataIl: "2031-04-21", stations: ST, intere: ST, finoA: "2031-04-20" }], "2031-04", "2031-04-28", Q.finoA).stations).toEqual(ST);
    // un file caricato prima di domenica non ci può arrivare
    expect(passo(percorsoMetaMese({ ...base, presenzeGls: "2031-04-08" }), "presenze-gls")).toMatchObject({ stato: "ora", nota: "le ultime sono del 08/04: servono fino al 20/04" });
  });
  it("un file senza il mese nel nome non «manca»: lo controlla la pagina", () => {
    const di = (x: object) => passo(percorsoMetaMese({ ...base, ...x }), "presenze-gls").nota, SENZA = "c'è un file del 21/04 che nel nome non dice il mese: lo controlla la pagina quando la apri";
    expect([di({ presenzeGls: null, presenzeSenzaMese: "2031-04-21" }), di({ presenzeGls: "2031-04-08", presenzeSenzaMese: "2031-04-21" })]).toEqual([SENZA, SENZA]);
    expect(di({ presenzeSenzaMese: "2031-04-22" })).toBe("caricate il 21/04/2031");
  });
  it("si contano solo i file che la persona può aprire, gli stessi che riprende la pagina", () => {
    const t = corpo("src/lib/percorsi.ts", "percorsoMetaMeseOra");
    expect(t).toContain("elencoFileCondivisi(PAGINE_PRESENZE_GLS)"); expect(t).not.toContain("db.fileCondiviso");
  });
  it("se al foglio scaricato mancavano dei file la fascia resta e lo dice; un foglio completo la toglie", () => {
    const p = percorsoMetaMese({ ...base, fogli: [{ il: "2031-04-21", giorno: 20, mancano: 3 }] })!;
    expect([s(p), completato(p), cosaResta(p)]).toEqual(["foglio:fatto", true, ["al foglio scaricato il 21/04 mancavano 3 file tra tracking e presenze GLS"]]);
    expect(percorsoMetaMese({ ...base, fogli: [{ il: "2031-04-21", giorno: 20, mancano: 3 }, { il: "2031-04-22", giorno: 20, mancano: 0 }] })).toBeNull();
    expect(foglioMeta({ il: "2031-04-21", meta: { giorno: 20, mancano: 1 } })).toEqual({ il: "2031-04-21", giorno: 20, mancano: 1 });
  });
  it("è fatta quando il foglio scaricato arriva a quella domenica: da lì la fascia sparisce", () => {
    expect(percorsoMetaMese({ ...base, fogli: [{ il: "2031-04-21", giorno: 20, mancano: 0 }] })).toBeNull();
    expect(passo(percorsoMetaMese({ ...base, fogli: [{ il: "2031-04-18", giorno: 17, mancano: 0 }] }), "stima").nota).toBe("il foglio scaricato il 18/04 arriva al 17");
  });
  it("sta in Costi e in Da fare, e la pagina porta alla prima lezione del corso", () => {
    expect(leggi("src/app/(app)/costi/layout.tsx")).toContain("percorsoMetaMeseOra(user)"); expect(leggi("src/app/(app)/home/page.tsx")).toContain("percorsoMetaMeseOra(user)");
    // chi non apre la pagina non se lo vede proporre da nessuna parte: non potrebbe mai finirlo
    expect(corpo("src/lib/percorsi.ts", "percorsoMetaMeseOra")).toContain('if (!can(user, "costi.run") || !puoAprire(user, "/costi/meta-mese")) return undefined;');
    // la prima lezione si apre sempre; quelle dopo no, finché non si è superata quella prima
    expect(corso("stima-meta-mese")!.lezioni[0].slug).toBe("la-giornata");
    expect(leggi("src/app/(app)/costi/meta-mese/page.tsx")).toContain('href="/corsi/stima-meta-mese/la-giornata"');
  });
});

describe("tracking mandati a payroll e ad Adecco", () => {
  const r = (il: string, destinatario: string, segnato: boolean, righe = 5) => ({ il, da: "Ufficio", meta: { mese: "2031-03", destinatario, segnato, ...(segnato ? { righe } : {}) } });
  it("vale l'ultima riga, e un annullamento la toglie", () => {
    expect(statoInvii([])).toEqual({ PAYROLL: null, ADECCO: null });
    const righe = [r("2031-04-02T08:00:00Z", "ADECCO", true), r("2031-04-01T08:00:00Z", "PAYROLL", true, 390), r("2031-04-01T09:00:00Z", "ADECCO", true), r("2031-04-01T10:00:00Z", "ADECCO", false)];
    expect(statoInvii(righe)).toEqual({ PAYROLL: { il: "2031-04-01T08:00:00Z", da: "Ufficio", righe: 390 }, ADECCO: { il: "2031-04-02T08:00:00Z", da: "Ufficio", righe: 5 } });
    expect(statoInvii(righe.slice(2)).ADECCO).toBeNull();
    expect(fraseInvio(statoInvii(righe).PAYROLL!, "01/04/2031, 10:00")).toBe("Segnato il 01/04/2031, 10:00 da Ufficio: 390 persone con le ore del mese salvate sul sito.");
    expect(fraseInvio({ il: "", da: null, righe: 0 }, "01/04/2031, 10:00")).toBe("Segnato il 01/04/2031, 10:00: sul sito le ore del mese non erano ancora salvate.");
  });
  it("due passi facoltativi in fondo alle presenze: non fermano e non entrano nel conto", () => {
    const st = ["DER1"], file = [{ station: "DER1", tipo: "SIC" }, { station: "DER1", tipo: "STD" }];
    const base = { mese: "2031-03", stations: st, file, verifiche: { stations: st, ultima: "2031-04-01", finoA: "2031-03-31" }, richiesteAperte: [], meseFine: "2031-03", oreSalvate: statoOreSalvate([{ station: "DER1", gruppo: "SIC" }, { station: "DER1", gruppo: "STD" }], st), zucchettiSalvato: true };
    // senza le spunte (lettura non riuscita) i passi non ci sono, e il resto non cambia
    expect(s(percorsoPresenze(base))).toBe("archivio:fatto verifica:fatto ore:fatto fine-mese:fatto");
    const p = percorsoPresenze({ ...base, invii: statoInvii([r("2031-03-31T22:30:00Z", "PAYROLL", true)]) });
    expect(s(p)).toMatch(/fine-mese:fatto invio-payroll:fatto invio-adecco:facoltativo$/);
    expect([completato(p), daFare([p])[0].obbligatori]).toEqual([true, 4]);
    // il giorno è quello di Roma
    expect(passo(p, "invio-payroll")).toMatchObject({ titolo: "Segna quando mandi i dipendenti all'ufficio paghe", nota: "segnato il 01/04/2031 da Ufficio", href: "/presenze/fine-mese?mese=2031-03#invio" });
  });
  it("mai agli operations: né l'azione né il riquadro", () => {
    expect(can({ role: "OPERATIONS" }, "presenze.run")).toBe(false);
    expect(corpo("src/app/(app)/presenze/actions.ts", "segnaInvioTracking")).toMatch(/assertCan\(user, "presenze\.run"\)[\s\S]*erroreMeseLavoro/);
    expect(leggi("src/app/(app)/presenze/fine-mese/FineMeseOps.tsx")).not.toMatch(/InvioTracking|segnaInvio/);
    expect(leggi("src/app/(app)/presenze/fine-mese/FineMeseClient.tsx")).toContain("<InvioTracking");
  });
});

describe("le righe del registro dei lavori", () => {
  it("ogni azione controlla sul server chi è e il mese", () => {
    for (const [file, nome, perm] of [["presenze/gls/actions.ts", "registraVerificaGls", "presenze.run"], ["presenze/gls/actions.ts", "registraZucchettiGls", "presenze.run"], ["costi/actions.ts", "registraFoglioMeta", "costi.run"], ["presenze/actions.ts", "segnaInvioTracking", "presenze.run"]]) {
      const c = corpo(`src/app/(app)/${file}`, nome);
      expect(c, nome).toContain(`assertCan(user, "${perm}")`); expect(c, nome).toContain("erroreMeseLavoro(");
      // nel registro solo il mese e dei conteggi
      expect(c.slice(c.indexOf("await audit(")).split("\n")[0], nome).not.toMatch(/nome|cf|nomi|driver/);
    }
    expect([erroreMeseLavoro("2031-04", "2031-04-30", "finito"), erroreMeseLavoro("2031-03", "2031-04-01", "finito"), erroreMeseLavoro("2031-04", "2031-04-01", "in-corso")]).toEqual(["Il mese non è ancora finito.", null, null]);
    expect([erroreMeseLavoro("2032-01", "2031-12-29", "prossimo"), erroreMeseLavoro("2032-02", "2031-12-29", "prossimo"), erroreMeseLavoro("2031-13", "2031-12-29", "prossimo")]).toEqual([null, "Il mese non è ancora cominciato.", "Il mese non è scritto bene."]);
  });
  it("non rifanno i conti pesanti: nessun numero li legge", () => {
    expect(leggi("src/lib/versioneDati.ts")).toContain("action not like 'lavori.%'");
  });
});
