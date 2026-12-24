import { describe, expect, it } from "vitest";
import { GRUPPI, PAGINE_INTERNE, cercaPagine, pagineCercabili } from "@/components/navModel";
import { PAROLE_RICERCA } from "@/components/paroleRicerca";

const pagine = pagineCercabili("ADMIN");
const primi = (q: string, n = 4) => cercaPagine(q, pagine).slice(0, n).map((p) => p.href);

describe("la ricerca capisce le parole di chi cerca", () => {
  // le parole con cui nello studio del 24/12/2026 non si trovava la pagina
  it.each([
    ["busta paga", "/personale-buste/archivio"], ["busta paga di ottobre", "/personale-buste/archivio"], ["gasolio", "/fatture-amazon/carburante"], ["somministrati", "/personale-fabbisogno"], ["restituire", "/vehicles/riconsegne"],
    ["noleggio", "/vehicles"], ["giacche", "/divise-dpi"], ["istruzioni", "/vademecum"], ["telefono", "/telefoni"], ["accesso", "/users"], ["query std", "/costi/consuntivo"],
    ["ferie", "/costi/ferie"], ["chi è in malattia oggi", "/personale-assenze/certificati"], ["contratti in scadenza", "/personale-fabbisogno"], ["furgoni che bastano", "/riunione"],
    ["dov'è il furgone", "/telematica/mappa"], ["quanto abbiamo guadagnato", "/conto-economico"], ["penali gls", "/costi/gls/mandati"], ["fatture", "/fatture-amazon"], ["fattura", "/fatture-amazon"],
    ["documenti amazon", "/compliance"], ["cedolino", "/personale-buste/archivio"], ["autista fermo", "/telematica/soste"], ["tracking", "/presenze/archivio"], ["incentivo", "/incentivi-peak"],
  ])("«%s» porta a %s tra i primi", (q, href) => { expect(primi(q, 5), primi(q, 8).join(" ")).toContain(href); });
  it.each([
    ["dove sono i furgoni", "/telematica/mappa"], ["furgoni il mese", "/telematica/mese"], ["multe", "/personale-buste"], ["password", "/account"], ["bollo", "/vehicles"], ["scadenza bollo", "/vehicles"], ["dove metto il file adit", "/costi/consuntivo"],
  ])("«%s» apre proprio %s", (q, href) => { expect((cercaPagine(q, pagine)[0] ?? cercaPagine(q, pagine, 8, true)[0])?.href).toBe(href); });
  // il giro delle novità promette che i nomi di prima si trovano ancora: anche quelli delle sezioni, che non sono pagine
  it.each([
    ["tutta l'azienda", "/panoramica"], ["panoramica per area", "/panoramica"], ["in breve", "/inizio"], ["telematica", "/telematica/mappa"], ["cosa non torna", "/controlli"], ["siti dei fornitori", "/portali"], ["strumenti e portali", "/portali"],
    ["telepass e area c", "/carburante-telepass/area-c"], ["telepass, fuel card e area c", "/carburante-telepass/anagrafiche"], ["fatture e fatturato", "/fatture-amazon/fatturato"], ["fatturato, fatture e rimborsi", "/fatture-amazon/fatturato"],
    ["conto economico", "/conto-economico"], ["dati amazon", "/portale-amazon"], ["caricamenti", "/caricamenti"], ["giri guidati", "/giri"], ["mandati gls", "/costi/gls/mandati"], ["compliance tool", "/compliance"], ["archivio buste", "/personale-buste/archivio"],
  ])("il nome di prima o della sezione, «%s», porta a %s", (q, href) => { expect(primi(q, 5), primi(q, 8).join(" ")).toContain(href); });
  // titolare 24/12/2026: la pagina c'era, ma con le sue parole non usciva
  it.each(["stima costi", "stima costi mezzi", "stima costi dei mezzi", "dashboard mezzi", "costi van", "mail costi", "costi mezzi", "costo per noleggiatore"])("«%s» apre la stima costi dei mezzi", (q) => { expect(primi(q, 1)).toEqual(["/vehicles/costi"]); });
  it("«dashboard» trova la stima costi dei mezzi e il Cruscotto", () => { expect(primi("dashboard", 5)).toEqual(expect.arrayContaining(["/vehicles/costi", "/cruscotto"])); });
  it("un nome e cognome o una targa con gli spazi non aprono una pagina", () => {
    for (const q of ["rossi mario", "costa anna", "conti marco", "testa marco", "hassan ali", "GL 123 AB", "bruni luca"]) expect(cercaPagine(q, pagine).map((p) => p.href), q).toEqual([]);
  });
  it("una parola non si trova in mezzo a un'altra: «ferie» non è «preferito»", () => {
    expect(cercaPagine("ferie", pagine.filter((p) => !/personale-buste|ferie/.test(p.href))).map((p) => p.href)).toEqual([]);
  });
  it("se nessuna pagina ha tutte le parole, le somiglianti si chiedono a parte, dalla parola più rara", () => {
    expect(cercaPagine("cedolino zzzz", pagine)).toEqual([]);
    expect(cercaPagine("cedolino zzzz", pagine, 5, true)[0].href).toBe("/personale-buste/archivio");
    expect(cercaPagine("zzzz", pagine, 5, true)).toEqual([]);
    expect(cercaPagine("zzzz", pagine)).toEqual([]);
    expect(cercaPagine("   ", pagine)).toEqual([]);
  });
  it("ogni pagina con le sue parole esiste", () => {
    const ci = new Set([...GRUPPI.flatMap((g) => g.voci.map((v) => v.href)), ...PAGINE_INTERNE.map((p) => p.href), "/account"]);
    expect(Object.keys(PAROLE_RICERCA).filter((h) => !ci.has(h))).toEqual([]);
  });
});
