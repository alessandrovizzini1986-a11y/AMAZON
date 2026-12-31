import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { Fogli } from "@/domain/gls/offerta";
import { eProposta, leggiProposta, periodoDelMese, propostaSalvata, type Proposta } from "@/domain/gls/proposta";
import { offertaSalvata } from "@/domain/gls/offerta";
import { PAGINA_PROPOSTA, soloPenaliGls, soloProposta } from "@/domain/gls/accessoPenali";
import { GRUPPO_PROPOSTA, SOLO_SUPER, bloccato, conProposta, menuPer } from "@/components/navModel";
import { parametriDelFile, provaProposta, tornaConIlFile } from "@/domain/gls/provaProposta";
import { parametriConMosse, propostaInTesto, provaInTesto } from "@/domain/gls/propostaChat";
import { passiProposta } from "@/content/tourProposta";
import { fraseAumento, frasePrezzo, fraseResta, leggiNumero } from "@/app/(app)/gls/tariffa/proposta/sintesi";

// numeri inventati: quelli veri stanno solo nel database
const q = (x: number) => [x, x + 1, x + 2, x + 3], PER = ["Gen–apr 2027", "Mag–ago 2027", "Set–dic 2027", "Da gennaio 2028"];
const tre = (nome: string, a: number) => [nome, a, a, a * 2];
const fogli = (): Fogli => ({
  "PROPOSTA PER GLS": [["Proposta"], ["1 — Cosa garantiamo", ...PER], ["Spedizioni affidate per rotta: partenza", ...q(10)], ["Spedizioni affidate per rotta: impegno a fine periodo", ...q(11)], ["Consegnate su 100 affidate, obiettivo", "9%", "9%", "9%", "9%"], ["Capacità massima al giorno, spedizioni affidate", 7, 7, 7, "da concordare"],
    ["2 — Il prezzo", ...PER], ["TARIFFA, € a spedizione affidata", 4, 3, 2, 1], ["La stessa tariffa, € a rotta", ...q(40)], ["Rotta annullata dopo la richiesta (abort), € a rotta", ...q(20)],
    ["3 — L’adeguamento", ...PER], ["Aumento della tariffa", ...q(0.01)], ["     € a spedizione", ...q(0.1)], ["     € a rotta", ...q(5)], ["TARIFFA CON L’AUMENTO, € a spedizione affidata", ...q(4.1)], ["     la stessa, € a rotta", ...q(45)],
    ["4 — In alternativa", ...PER], ["Due tariffe, stesso totale: furgoni e cassonati, € a spedizione", ...q(3)], ["     sponde e motrici, € a rotta", ...q(60)], ["Sabato a chiamata, € a rotta", ...q(40)], ["5 — Le condizioni"], ["• Una condizione inventata."]],
  "COSA È SUCCESSO NEL 2026": [["", "Gennaio", "Febbraio", "Due mesi"], ...["Spedizioni affidate", "Rotte fatte", "Affidate per rotta", "Autisti e motricisti", "Interinali", "Coordinatori e ufficio", "Mezzi", "Telefoni, DPI, formazione, materiale", "TUTTI I COSTI", "Struttura, 7%", "Margine che è rimasto", "FATTURATO", "Costo di una rotta", "Fatturato di una rotta", "Costo di una spedizione"].map((x, i) => tre(x, i + 1)),
    ...["Tutte", "Senza scioperi, agosto e sabati", "Senza le giornate sotto le 9 spedizioni", "GIORNATE BUONE: senza affiancamenti"].map((x) => [x, 1, 2, 3, 4, 5, 6]), ["1. Una frase inventata."]],
  "I CONTI": [["ESODO NEL PREZZO?  SI / NO", "SI"], ["PREMIO DI RISULTATO 2027, € al mese (pieno)", 12, "quanto", null, 0.5], ["1 — Le leve"], ["Responsabili che escono a consegnare: quanti", 0, 1, 1, 1], ["     giorni al mese, ciascuno", 0, 2, 2, 2], ["Malattie, infortuni e congedi su 100 giornate", ...q(0.1)], ["Cassonati che posso restituire, al massimo", 1],
    ["2 — Chi serve"], ["Spedizioni al mese", ...q(900)], ["Rotte al mese", ...q(90)], ["Autisti + motricisti", "8+1", "7+1", "6+1", "5+1"], ["Autisti ancora da far uscire a inizio periodo, se ne esce uno al mese", 0, 1, 2, 3], ["Interinali, in media", ...q(1)], ["Coordinatori + ufficio", "1+1", "1+1", "1+1", "1+1"], ["Mezzi", ...q(8)],
    ["3 — Quanto costa una rotta (€)"], ...["Autisti e motricisti", "Interinali", "Coordinatori e ufficio", "Mezzi", "Telefoni, DPI, formazione, materiale", "COSTO DI UNA ROTTA", "Esodo e penali", "Struttura, 7%", "SOTTO QUESTO PREZZO SI PERDE", "Prezzo con il margine pieno (6,5%)"].map((x, i) => [x, ...q(100 + i * 10)]),
    ["4 — Quanto ci resta"], ["CI RESTA AL MESE, con i costi del 2026", ...q(5)], ["CI RESTA AL MESE, con gli aumenti del 2027", -4, -3, -2, -1], ["Se il prezzo scende ma restiamo a 10", ...q(1)], ["PREZZO MINIMO A ROTTA PER NON PERDERE, con gli aumenti", ...q(39)],
    ["5 — Gli aumenti del 2027"], ["Contratto, € al mese", ...q(1)], ["Premio di risultato, € al mese", ...q(2)], ["DA COPRIRE AL MESE, con la struttura", ...q(3)], ["Contratto nazionale: scatto del 1° gennaio", 0.1, 0.2], ["COSA CHIEDIAMO A GLS DI COPRIRE?", "Contratto", "", "", 0.03], ["CI RESTA AL MESE, con l’adeguamento scelto", 700, 0, -300, -1200], ...["Nessun adeguamento", "Solo lo scatto di giugno", "Percentuale fissa", "Tutti e due gli scatti", "Scatti e premio"].map((x) => [x, ...q(1)]), ["1. Un conto inventato."]],
  "LE 3 IPOTESI": [["1 — I prezzi", ...PER], ["2 — A confronto", "A · Una", "B · Due", "C · Tre"], ["Come funziona", "uno", "due", "tre"], ["3 — I numeri"], ["1. La A."]],
  "DATI E PROVE": [["1 — I numeri fissi"], ["Coordinatori e ufficio, al mese", 30], ["Motricisti, al mese", 10], ["Autisti a libro paga, media", 8], ["Assenze del 2026", 0.2], ["Ferie e permessi (ROL) del 2026, su quelle assenze", 0.1], ["Un giorno di malattia, rispetto a uno lavorato", 0.5], ["Mezzi in flotta", 10], ["Struttura, sui costi", 0.1], ["Margine pieno, sui costi", 0.05], ["Esodo, al mese", 20],
    ["2 — Mese per mese"], ["Penali", 4, 6], ["3 — Furgoni e cassonati"], ["Cassonato", 9], ["Cassonato", 8], ["Furgone", 5], ["4 — Le prove"], ["Prova", "Numero del file", "Controllo", "Esito", "Cosa"], ["Rotte", 3, 3, "Torna", "Inventata."], ["5 — Cosa manca"], ["• Manca una cosa."]],
});
const letta = (): Proposta => { const r = leggiProposta(fogli()); if (!("proposta" in r)) throw new Error(r.manca.join()); return r.proposta; };
const leggi = (p: string) => readFileSync(p, "utf8");

describe("proposta di tariffa letta dall'Excel", () => {
  it("si riconosce dai fogli e prende le righe giuste, anche con lo stesso nome in parti diverse", () => {
    expect(eProposta(["PROPOSTA PER GLS", "I CONTI"])).toBe(true); expect(eProposta(["OFFERTA", "BREAK EVEN"])).toBe(false);
    const p = letta();
    expect(p.periodi).toEqual(PER); expect(p.prezzo.capacita).toEqual([7, 7, 7, null]);
    expect(p.conti.mezzi).toEqual(q(8)); expect(p.conti.costo[3]).toEqual({ nome: "Mezzi", valori: q(130) });
    expect(p.conti.daUscire).toEqual([0, 1, 2, 3]); expect(p.adeguamento.rotta).toEqual(q(5)); expect(p.adeguamento.tariffaRotta).toEqual(q(45)); expect(p.conti.quotaPremio).toBe(0.5);
    expect(p.anno.mesi).toEqual(["Gennaio", "Febbraio", "Due mesi"]); expect(p.anno.giornate).toHaveLength(4); expect(p.ipotesi.righe).toEqual([{ nome: "Come funziona", testi: ["uno", "due", "tre"] }]);
    expect(p.condizioni).toEqual(["Una condizione inventata."]); expect(p.mancano).toEqual(["Manca una cosa."]);
  });
  it("nel database non si confonde con l'offerta di prima", () => {
    const p = JSON.parse(JSON.stringify(letta()));
    expect(propostaSalvata(p)).toEqual(letta()); expect(offertaSalvata(p)).toBeNull(); expect(propostaSalvata({ tipo: "proposta", manca: ["x"] })).toBeNull();
  });
  it("una riga che manca, una prova che non torna o un prezzo a zero: niente numeri in pagina", () => {
    const senza = fogli(); senza["I CONTI"] = senza["I CONTI"].filter((r) => r[0] !== "Mezzi" || typeof r[1] !== "number" || r[1] < 100);
    expect(leggiProposta(senza)).toEqual({ manca: ["«Mezzi» nel foglio I CONTI"] });
    const storta = fogli(); storta["DATI E PROVE"].find((r) => r[0] === "Rotte")![3] = "NON TORNA"; expect(leggiProposta(storta)).toEqual({ manca: ["la prova «Rotte» non torna"] });
    const zero = fogli(); zero["PROPOSTA PER GLS"].find((r) => String(r[0]).startsWith("TARIFFA, €"))![1] = 0; expect("manca" in leggiProposta(zero)).toBe(true);
  });
  it("il periodo di un mese", () => { expect(["2026-12", "2027-01", "2027-04", "2027-05", "2027-12", "2028-01"].map(periodoDelMese)).toEqual([0, 0, 0, 1, 2, 3]); });
  it("l'aumento è uno solo, e parte dal 1° giugno", () => {
    const x = letta(); expect(fraseAumento(x)).toBeNull();
    x.adeguamento = { ...x.adeguamento, cosa: "Giugno", pct: [0, 0.014, 0.014, 0.014], tariffaSpedizione: [4, 3.04, 2, 1] };
    expect(fraseAumento(x)).toBe("Dal 1° giugno 2027 la tariffa sale dell'1,4%, per lo scatto del contratto nazionale: a maggio resta 3,00 €, da giugno è 3,04 €.");
  });
  it("le frasi: «sì» solo se resta in tutti i periodi", () => {
    expect(frasePrezzo(letta())).toBe("Da 4,00 € a spedizione si scende a 1,00 €. In cambio ogni furgone passa da 10 a 13 spedizioni affidate.");
    expect(fraseResta([1, 0, 2, 3], PER, "così")).toBe("Sì, così: in ogni periodo ci resta qualcosa.");
    expect(fraseResta([700, 0, -300, -1200], PER, "così")).toBe("Solo in parte, così: mancano circa 300 € al mese in set–dic 2027 e circa 1.200 € al mese da gennaio 2028.");
    expect(fraseResta([-100, -100, -100, -100], PER, "così")).toMatch(/^No, così/);
  });
});

describe("e se cambio qualcosa?", () => {
  // una proposta inventata che torna: costi di due mesi, 100 rotte al mese da 10 spedizioni
  const p = (): Proposta => {
    const x = letta(), due = (v: number) => [v, v, v * 2];
    x.anno = { ...x.anno, rotte: due(100), costi: [["Autisti e motricisti", 810], ["Interinali", 40], ["Coordinatori e ufficio", 30], ["Mezzi", 100], ["Telefoni", 20]].map(([nome, v]) => ({ nome: nome as string, valori: due(v as number) })) };
    x.conti = { ...x.conti, spedizioni: [1000, 1000, 1000, 1000], rotte: [100, 100, 80, 80], assenze: [0.1, 0.1, 0.1, 0.1], responsabili: [0, 0, 0, 0], giorniResponsabili: [0, 0, 0, 0], premio: 10, quotaPremio: 1 };
    x.prezzo = { ...x.prezzo, rotta: [12, 12, 14, 14] };
    return x;
  };
  const prova = (cambia: Partial<ReturnType<typeof parametriDelFile>> = {}) => provaProposta(p(), { ...parametriDelFile(p()), ...cambia });
  it("il conto a mano: costo, pareggio, scatti e cosa copre GLS", () => {
    const [a, b, c] = prova();
    // 810 + 40 + 30 + 100 + 20 = 1.000 al mese; più esodo 20 e penali 5, per 1,1
    expect(a.costoRotta).toBeCloseTo(10); expect(a.pareggio).toBeCloseTo(11.275); expect(a.resta26).toBeCloseTo(72.5);
    // scatto del 10% su 880 di lavoro, più il premio 10, per 1,1; GLS copre lo scatto
    expect(a.minimo).toBeCloseTo(11.275 + (88 + 10) * 1.1 / 100); expect(a.resta).toBeCloseTo(72.5 - 11);
    expect(b.resta).toBeCloseTo(a.resta); expect(prova({ copre: "Niente" })[1].resta).toBeCloseTo(72.5 - 11 - 880 * (1.1 * 1.15 - 1) * 1.1);
    // 80 rotte: otto mezzi, si restituiscono un cassonato e il furgone (il secondo cassonato no)
    expect(prova({ copre: "Giugno" })[0].adeguamento).toBe(0); // uno scatto del 20% su 880 di lavoro già cresciuto del 10%: un aumento solo, che nei quattro mesi vale per tre
    const g = prova({ copre: "Giugno" })[1]; expect(g.adeguamento).toBe(0.177); expect(g.resta).toBeCloseTo(prova({ copre: "Niente" })[1].resta + 1200 * 0.177 * 0.75);
    expect(c.mezzi).toBe(8); expect(c.costoRotta * 80).toBeCloseTo(800 * 0.8 + 10 + 40 * 0.8 + 30 + (100 - 9 - 5) + 20); expect(c.autisti).toBeCloseTo(6.4);
  });
  it("ogni parametro si muove nel verso giusto", () => {
    const base = prova()[2].resta, r = (x: Parameters<typeof prova>[0]) => prova(x)[2].resta;
    expect(r({ responsabili: [0, 0, 1, 1], giorni: [0, 0, 5, 5] })).toBeGreaterThan(base); expect(r({ assenze: [0.1, 0.1, 0.05, 0.05] })).toBeGreaterThan(base);
    // ferie e ROL restano: chi azzera malattie, infortuni e congedi ha ancora 10 assenti su 100
    expect(prova({ assenze: [0, 0, 0, 0] })[0].autisti).toBeCloseTo((8 * 0.8) / 0.9);
    expect(r({ prezzo: [12, 12, 13, 13] })).toBeLessThan(base); expect(r({ esodo: false })).toBeCloseTo(base + 22); expect(r({ quotaPremio: 0 })).toBeCloseTo(base + 11); expect(r({ copre: "Tutto" })).toBeCloseTo(base + 11); expect(r({ cassonati: 0 })).toBeCloseTo(base - 9 * 1.1);
  });
  it("se i conti non ridanno i numeri del file la prova non si mostra", () => { expect(tornaConIlFile(letta())).toBe(false); });
  it("i numeri scritti a mano", () => { expect(["84.131", "84131", "23,5", "23.5", "2 %", "1.234,5"].map(leggiNumero)).toEqual([84131, 84131, 23.5, 23.5, 2, 1234.5]); expect(["", "due", "-3", "1,2,3"].map(leggiNumero)).toEqual([null, null, null, null]); });
});

describe("l'assistente sulla proposta", () => {
  const file = (): Fogli => { const f = fogli(); f["I CONTI"].find((r) => r[0] === "Malattie, infortuni e congedi su 100 giornate")!.push("Obiettivo inventato."); f["LE 3 IPOTESI"].splice(4, 0, ["Il sabato, in un anno", "a", "b", "c"], ["Costi in più per lavorare il sabato", null, null, 77]); return f; };
  const p = (): Proposta => { const r = leggiProposta(file()); if (!("proposta" in r)) throw new Error(r.manca.join()); return r.proposta; };
  it("legge tutto quello che c'è nella pagina e nel file, con le spiegazioni", () => {
    const t = propostaInTesto(p());
    for (const x of ["Tariffa € a spedizione affidata | 4,00 | 3,00 | 2,00 | 1,00", "| da concordare", "- Una condizione inventata.", "Malattie, infortuni e congedi su 100 giornate: Obiettivo inventato.", "Costi in più per lavorare il sabato: differenza 77", "Come funziona | uno | due | tre", "- Manca una cosa."]) expect(t, x).toContain(x);
    expect(t).not.toMatch(/undefined|NaN|\[object/);
  });
  it("cambia solo quello che gli si chiede, e rifiuta numeri impossibili", () => {
    const base = parametriDelFile(p()), x = parametriConMosse(p(), { responsabili: [null, 2, 2, 2], assenze: [null, null, 23, null], premio: 50, copre: "Niente" });
    if (typeof x === "string") throw new Error(x);
    expect(x.responsabili).toEqual([base.responsabili[0], 2, 2, 2]); expect(x.assenze[2]).toBeCloseTo(0.23); expect(x.assenze[0]).toBe(base.assenze[0]); expect(x.quotaPremio).toBe(0.5); expect(x.copre).toBe("Niente"); expect(x.prezzo).toEqual(base.prezzo);
    for (const m of [{ responsabili: [1, 2] }, { prezzo: [1, 1, 1, 1] }, { assenze: [0, 0, 0, 90] }, { spedizioni: "tante" }, { copre: "Boh" }]) expect(typeof parametriConMosse(p(), m), JSON.stringify(m)).toBe("string");
    expect(provaInTesto(p(), x)).toContain("Differenza al mese €");
  });
  it("ha solo la proposta: niente dati del sito, niente appunti, niente modifiche ai dati", () => {
    const s = leggi("src/lib/assistente/strumenti.ts"), t = leggi("src/lib/assistente/tariffa.ts");
    expect(s).toContain("strumentiTariffa = (user: SessionUser, ctx: Contesto) => [...strumentiProposta(), strumentoRichiesta(user, ctx)]");
    expect(t).not.toMatch(/tariffaNota|datiTariffa|vistePer|azioniPer|@\/lib\/db/);
    expect(s).toContain("if (user.superAdmin) strumenti.push(...strumentiProposta())");
    const r = leggi("src/app/api/assistente/route.ts"); expect(r).toContain("!puoUsareAssistente(user.role) && !!user.proposta"); expect(r).toMatch(/soloTariffa \? strumentiTariffa\(.*\) : strumentiPer\(/);
    expect(soloProposta("/api/assistente")).toBe(true); expect(soloProposta("/api/assistente/azione")).toBe(false); expect(soloPenaliGls("/api/assistente", "GLS_COMPLETO")).toBe(false);
  });
  it("il giro guidato spiega la chat solo se c'è, e la password solo a chi ha ancora quella di un altro", () => {
    const id = (chat: boolean, password: boolean) => passiProposta({ nome: "Prova", chat, password }).map((x) => x.id);
    expect(id(true, true)).toEqual(["prop-benvenuto", "prop-prezzo", "prop-resta", "prop-prova", "prop-malattie", "prop-chiedi", "prop-modifica", "prop-password", "prop-fine"]);
    expect(id(false, false)).toEqual(["prop-benvenuto", "prop-prezzo", "prop-resta", "prop-prova", "prop-malattie", "prop-fine"]);
    const vista = leggi("src/app/(app)/gls/tariffa/proposta/PropostaVista.tsx"); for (const b of ["prop-prezzo", "prop-resta", "prop-prova"]) expect(vista).toContain(`data-tour="${b}"`);
  });
});

describe("conti a parte", () => {
  it("chi apre la proposta legge solo gli appunti che il titolare ha scelto di mostrare", () => {
    const lib = leggi("src/lib/gls/tariffa.ts"), pag = leggi("src/app/(app)/gls/tariffa/proposta/page.tsx"), az = leggi("src/app/(app)/gls/tariffa/actions.ts"), chat = leggi("src/lib/assistente/tariffa.ts");
    expect(lib).toMatch(/contiAParte = \(\) => db\.tariffaNota\.findMany\(\{ where: \{ toltaIl: null, condivisa: true \}/);
    expect(pag).toContain("contiAParte()"); expect(pag).not.toMatch(/datiTariffa|tariffaNota/); expect(chat).toContain("contiAParte()");
    expect(leggi("prisma/schema.prisma")).toMatch(/condivisa +Boolean +@default\(false\)/);
    const f = az.slice(az.indexOf("export async function condividiNotaTariffa")); expect(f.slice(0, 200)).toContain("requireSuperAdmin()");
    expect(az).toContain("condivisa: vecchia?.condivisa ?? false");
  });
});

describe("chi vede la proposta", () => {
  it("si aprono solo la pagina e il suo Excel, mai il resto della trattativa", () => {
    for (const p of [PAGINA_PROPOSTA, "/api/gls/tariffa/proposta"]) expect(soloProposta(p), p).toBe(true);
    for (const p of ["/gls/tariffa", "/api/gls/tariffa/abc", "/gls/tariffa/proposta/altro", "/gls/tariffa/propostaccia"]) expect(soloProposta(p), p).toBe(false);
    // il ruolo da solo non basta
    for (const r of ["GLS_PENALI", "GLS_COMPLETO"]) for (const p of ["/gls/tariffa", PAGINA_PROPOSTA, "/api/gls/tariffa/proposta"]) expect(soloPenaliGls(p, r), `${r} ${p}`).toBe(false);
    expect(bloccato(PAGINA_PROPOSTA, SOLO_SUPER)).toBe(true); expect(bloccato("/api/gls/tariffa/proposta", SOLO_SUPER)).toBe(true);
    expect(menuPer("GLS_COMPLETO").flatMap((g) => g.items.map((i) => i.href))).not.toContain(PAGINA_PROPOSTA); expect(GRUPPO_PROPOSTA.items[0].href).toBe(PAGINA_PROPOSTA);
    // chi ha già i costi la trova lì: stessi gruppi di prima, la barra non si allunga
    const m = conProposta(menuPer("GLS_COMPLETO")); expect(m).toHaveLength(menuPer("GLS_COMPLETO").length); expect(m.find((g) => g.id === "pen-costi")!.items[0].href).toBe(PAGINA_PROPOSTA);
    expect(conProposta(menuPer("GLS_PENALI")).at(-1)).toBe(GRUPPO_PROPOSTA);
  });
  it("il blocco sta sul server, in pagina e nello scarico, e vale solo per chi vede i costi ed è in elenco", () => {
    for (const p of ["src/app/(app)/gls/tariffa/proposta/page.tsx", "src/app/api/gls/tariffa/proposta/route.ts"]) expect(leggi(p), p).toContain("await requireProposta()");
    const auth = leggi("src/lib/auth.ts");
    expect(auth).toContain('proposta: session.role === "GLS_COMPLETO" && (await vedeProposta(session.id))');
    expect(auth.split("async function requireProposta")[1].slice(0, 160)).toContain("!user.superAdmin && !user.proposta) redirect");
    // lo scarico non accetta un file a scelta
    expect(leggi("src/app/api/gls/tariffa/proposta/route.ts")).not.toMatch(/params|searchParams/);
  });
});
