import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { Fogli } from "@/domain/gls/offerta";
import { eProposta, leggiProposta, periodoDelMese, propostaSalvata, type Proposta } from "@/domain/gls/proposta";
import { offertaSalvata } from "@/domain/gls/offerta";
import { PAGINA_PROPOSTA, soloPenaliGls, soloProposta } from "@/domain/gls/accessoPenali";
import { GRUPPO_PROPOSTA, SOLO_SUPER, bloccato, menuPer } from "@/components/navModel";
import { frasePrezzo, fraseResta } from "@/app/(app)/gls/tariffa/proposta/sintesi";

// numeri inventati: quelli veri stanno solo nel database
const q = (x: number) => [x, x + 1, x + 2, x + 3], PER = ["Gen–apr 2027", "Mag–ago 2027", "Set–dic 2027", "Da gennaio 2028"];
const tre = (nome: string, a: number) => [nome, a, a, a * 2];
const fogli = (): Fogli => ({
  "PROPOSTA PER GLS": [["Proposta"], ["1 — Cosa garantiamo", ...PER], ["Spedizioni affidate per rotta: partenza", ...q(10)], ["Spedizioni affidate per rotta: impegno a fine periodo", ...q(11)], ["Consegnate su 100 affidate, obiettivo", "9%", "9%", "9%", "9%"], ["Capacità massima al giorno, spedizioni affidate", 7, 7, 7, "da concordare"],
    ["2 — Il prezzo", ...PER], ["TARIFFA, € a spedizione affidata", 4, 3, 2, 1], ["La stessa tariffa, € a rotta", ...q(40)], ["Rotta annullata dopo la richiesta (abort), € a rotta", ...q(20)],
    ["3 — L’adeguamento", ...PER], ["Aumento da aggiungere alla tariffa", ...q(0.01)], ["     € a spedizione", ...q(0.1)], ["     € a rotta", ...q(5)], ["TARIFFA CON L’ADEGUAMENTO, € a spedizione affidata", ...q(4.1)], ["     la stessa, € a rotta", ...q(45)],
    ["4 — In alternativa", ...PER], ["Due tariffe, stesso totale: furgoni e cassonati, € a spedizione", ...q(3)], ["     sponde e motrici, € a rotta", ...q(60)], ["Sabato a chiamata, € a rotta", ...q(40)], ["5 — Le condizioni"], ["• Una condizione inventata."]],
  "COSA È SUCCESSO NEL 2026": [["", "Gennaio", "Febbraio", "Due mesi"], ...["Spedizioni affidate", "Rotte fatte", "Affidate per rotta", "Autisti e motricisti", "Interinali", "Coordinatori e ufficio", "Mezzi", "Telefoni, DPI, formazione, materiale", "TUTTI I COSTI", "Struttura, 7%", "Margine che è rimasto", "FATTURATO", "Costo di una rotta", "Fatturato di una rotta", "Costo di una spedizione"].map((x, i) => tre(x, i + 1)),
    ...["Tutte", "Senza scioperi, agosto e sabati", "Senza le giornate sotto le 9 spedizioni", "GIORNATE BUONE: senza affiancamenti"].map((x) => [x, 1, 2, 3, 4, 5, 6]), ["1. Una frase inventata."]],
  "I CONTI": [["ESODO NEL PREZZO?  SI / NO", "SI"], ["PREMIO DI RISULTATO 2027, € al mese (pieno)", 12, "quanto", null, 0.5], ["1 — Le leve"], ["Responsabili che escono a consegnare: quanti", 0, 1, 1, 1], ["     giorni al mese, ciascuno", 0, 2, 2, 2], ["Assenze su 100 giornate", ...q(0.1)],
    ["2 — Chi serve"], ["Spedizioni al mese", ...q(900)], ["Rotte al mese", ...q(90)], ["Autisti + motricisti", "8+1", "7+1", "6+1", "5+1"], ["Autisti ancora da far uscire a inizio periodo, se ne esce uno al mese", 0, 1, 2, 3], ["Interinali, in media", ...q(1)], ["Coordinatori + ufficio", "1+1", "1+1", "1+1", "1+1"], ["Mezzi", ...q(8)],
    ["3 — Quanto costa una rotta (€)"], ...["Autisti e motricisti", "Interinali", "Coordinatori e ufficio", "Mezzi", "Telefoni, DPI, formazione, materiale", "COSTO DI UNA ROTTA", "Esodo e penali", "Struttura, 7%", "SOTTO QUESTO PREZZO SI PERDE", "Prezzo con il margine pieno (6,5%)"].map((x, i) => [x, ...q(100 + i * 10)]),
    ["4 — Quanto ci resta"], ["CI RESTA AL MESE, con i costi del 2026", ...q(5)], ["CI RESTA AL MESE, con gli aumenti del 2027", -4, -3, -2, -1], ["Se il prezzo scende ma restiamo a 10", ...q(1)], ["PREZZO MINIMO A ROTTA PER NON PERDERE, con gli aumenti", ...q(39)],
    ["5 — Gli aumenti del 2027"], ["Contratto, € al mese", ...q(1)], ["Premio di risultato, € al mese", ...q(2)], ["DA COPRIRE AL MESE, con la struttura", ...q(3)], ["COSA CHIEDIAMO A GLS DI COPRIRE?", "Contratto"], ["CI RESTA AL MESE, con l’adeguamento scelto", 700, 0, -300, -1200], ...["Nessun adeguamento", "Percentuale fissa", "Solo il contratto", "Contratto e premio"].map((x) => [x, ...q(1)]), ["1. Un conto inventato."]],
  "LE 3 IPOTESI": [["1 — I prezzi", ...PER], ["2 — A confronto", "A · Una", "B · Due", "C · Tre"], ["Come funziona", "uno", "due", "tre"], ["3 — I numeri"], ["1. La A."]],
  "DATI E PROVE": [["4 — Le prove"], ["Prova", "Numero del file", "Controllo", "Esito", "Cosa"], ["Rotte", 3, 3, "Torna", "Inventata."], ["5 — Cosa manca"], ["• Manca una cosa."]],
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
    const storta = fogli(); storta["DATI E PROVE"][2][3] = "NON TORNA"; expect(leggiProposta(storta)).toEqual({ manca: ["la prova «Rotte» non torna"] });
    const zero = fogli(); zero["PROPOSTA PER GLS"].find((r) => String(r[0]).startsWith("TARIFFA, €"))![1] = 0; expect("manca" in leggiProposta(zero)).toBe(true);
  });
  it("il periodo di un mese", () => { expect(["2026-12", "2027-01", "2027-04", "2027-05", "2027-12", "2028-01"].map(periodoDelMese)).toEqual([0, 0, 0, 1, 2, 3]); });
  it("le frasi: «sì» solo se resta in tutti i periodi", () => {
    expect(frasePrezzo(letta())).toBe("Da 4,00 € a spedizione si scende a 1,00 €. In cambio ogni furgone passa da 10 a 13 spedizioni affidate.");
    expect(fraseResta([1, 0, 2, 3], PER, "così")).toBe("Sì, così: in ogni periodo ci resta qualcosa.");
    expect(fraseResta([700, 0, -300, -1200], PER, "così")).toBe("Solo in parte, così: mancano circa 300 € al mese in set–dic 2027 e circa 1.200 € al mese da gennaio 2028.");
    expect(fraseResta([-100, -100, -100, -100], PER, "così")).toMatch(/^No, così/);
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
