import { describe, it, expect } from "vitest";
import type { Role } from "@prisma/client";
import { GRUPPI, GRUPPI_DESTRA, SEGUE, SEZIONI, SOLO_SUPER, comeVoceMenu, schedeSezione, gruppoAttivo, menuAttivo, menuPer, paginaIniziale, voceAttiva, voceDi, vociBarra, vociPer } from "@/components/navModel";
import { can } from "@/lib/rbac";
import { daFare, stati } from "@/domain/percorsi/percorso";

const RUOLI: Role[] = ["ADMIN", "RESP_MEZZI", "CONTROLLO", "STAGISTA", "DRIVER"];

describe("menu a gruppi", () => {
  it("ogni ruolo vede solo le voci permesse, nei gruppi per tema", () => {
    expect(menuPer("ADMIN").map((g) => g.label)).toEqual(["Oggi", "Amazon", "GLS", "Soldi", "Persone", "Mezzi", "File e controlli", "Aiuto", "Impostazioni"]);
    expect(menuPer("CONTROLLO").map((g) => g.label)).toEqual(["Oggi", "Amazon", "GLS", "Soldi", "Persone", "File e controlli", "Aiuto"]);
    expect(menuPer("RESP_MEZZI").map((g) => g.label)).toEqual(["Oggi", "Amazon", "Soldi", "Mezzi", "Aiuto"]);
    expect(menuPer("DRIVER").flatMap((g) => g.items.map((v) => v.href))).toEqual(["/vehicles"]);
    expect(menuPer("STAGISTA").flatMap((g) => g.items.map((v) => v.href))).toEqual(["/vademecum", "/corsi"]);
    const hrefs = GRUPPI.flatMap((g) => g.voci.map((v) => v.href));
    expect(new Set(hrefs).size).toBe(hrefs.length);
  });
  it("menu corto: al massimo 7 gruppi di lavoro (dal 24/12/2026 «File e controlli» è uno solo) e 7 voci per gruppo nel menu (le sezioni contano uno); Aiuto e Impostazioni a destra", () => {
    expect(GRUPPI.filter((g) => !GRUPPI_DESTRA.includes(g.id)).length).toBeLessThanOrEqual(7);
    for (const g of menuPer("ADMIN")) expect(comeVoceMenu(g).items.length, g.id).toBeLessThanOrEqual(7);
    for (const g of GRUPPI) for (const v of g.voci) if (v.sez) expect(SEZIONI[v.sez], v.href).toBeTruthy();
    // vale per chiunque, anche per chi ha delle voci nascoste: una sezione spezzata non deve allungare il menu
    for (const r of RUOLI) for (const g of menuPer(r, SOLO_SUPER)) expect(comeVoceMenu(g).items.length, `${r} ${g.id}`).toBeLessThanOrEqual(7);
    expect(GRUPPI.slice(-2).map((g) => g.id)).toEqual(GRUPPI_DESTRA);
    // le schede delle sezioni non si ripetono nel menu
    expect(GRUPPI.flatMap((g) => g.voci.map((v) => v.href))).not.toContain("/fatture-amazon/forecast/storico");
  });
  it("ogni voce, ogni sezione e ogni gruppo dicono in una riga corta cosa c'è dentro (si legge sul telefono)", () => {
    const righe = [...GRUPPI.map((g) => [g.label, g.descr]), ...GRUPPI.flatMap((g) => g.voci.map((v) => [v.href, v.descr])), ...Object.entries(SEZIONI).map(([k, s]) => [k, s.descr])];
    for (const [chi, descr] of righe) { expect(descr?.trim(), chi).toBeTruthy(); expect(descr!.length, `${chi}: ${descr}`).toBeLessThanOrEqual(90); }
    // la riga arriva fino al menu disegnato, anche per una sezione e per il gruppo
    for (const g of menuPer("ADMIN").map(comeVoceMenu)) { expect(g.descr, g.id).toBeTruthy(); for (const v of g.items) expect(v.descr, v.href).toBeTruthy(); }
  });
  it("nel menu due voci non si chiamano mai allo stesso modo, e nessuna si chiama come il suo gruppo", () => {
    const nomi = menuPer("ADMIN").map(comeVoceMenu).flatMap((g) => g.items.map((v) => { expect(v.label, g.id).not.toBe(g.label); return v.label; }));
    expect(new Set(nomi).size).toBe(nomi.length);
  });
  it("le voci di ogni ruolo rispettano i permessi", () => {
    for (const r of RUOLI) for (const g of GRUPPI) for (const v of g.voci) if (menuPer(r).some((x) => x.items.some((i) => i.href === v.href))) expect(can({ role: r }, v.perm), `${r} ${v.href}`).toBe(true);
  });
  it("voce attiva = percorso più lungo; il gruppo segue la voce", () => {
    const g = menuPer("ADMIN"), voci = g.flatMap((x) => x.items);
    expect(voceAttiva("/vehicles/listini", voci)?.label).toBe("Listini noleggiatori");
    expect(voceAttiva("/vehicles/abc123", voci)?.label).toBe("Elenco dei furgoni");
    expect(voceAttiva("/costi/gls", voci)?.label).toBe("Costo del personale GLS");
    expect(gruppoAttivo("/costi/gls", g)?.id).toBe("gls");
    expect(voceAttiva("/costi/fine-mese", voci)?.label).toBe("Costo del personale Amazon");
    expect(gruppoAttivo("/fatture-amazon/rimborsi", g)?.id).toBe("amazon");
    expect(gruppoAttivo("/carburante-telepass/q8", g)?.id).toBe("soldi");
    // dal 24/12/2026 le buste stanno tutte in Persone, con le ferie
    for (const p of ["/personale-buste", "/personale-buste/controlli", "/personale-buste/archivio", "/personale-buste/tredicesime", "/costi/ferie"]) expect(gruppoAttivo(p, g)?.id, p).toBe("personale");
    for (const p of ["/caricamenti", "/controlli/totali", "/archivio"]) expect(gruppoAttivo(p, g)?.id, p).toBe("controlli");
    expect(gruppoAttivo("/telematica/giornata", g)?.id).toBe("flotta");
    expect(gruppoAttivo("/portali", g)?.id).toBe("aiuto");
    expect(gruppoAttivo("/users", g)?.id).toBe("gestione");
    expect(voceAttiva("/fatture-amazon/forecast/storico", voci)?.label).toBe("Rotte previste");
    expect(gruppoAttivo("/account", g)).toBeNull();
  });
});

describe("un gruppo per appalto (titolare 23/12/2026)", () => {
  const menu = (id: string, nascosti: string[] = []) => comeVoceMenu(menuPer("ADMIN", nascosti).find((g) => g.id === id) ?? { id, label: "", icon: "home", items: [] }).items;
  it("Amazon e GLS stanno subito dopo Oggi, con dentro le loro pagine; gli indirizzi sono quelli di sempre", () => {
    expect(menu("amazon").map((v) => [v.label, v.href])).toEqual([["Rotte previste", "/fatture-amazon/forecast"], ["Rotte fatte", "/portale-amazon"], ["Fatturato, fatture e rimborsi", "/fatture-amazon"], ["Premi di Natale da Amazon", "/incentivi-peak"], ["Come ci giudica Amazon", "/qualita-amazon"], ["Costo di un pacco Amazon", "/costo-pacco"], ["Documenti da mandare", "/compliance"]]);
    expect(menu("gls").map((v) => [v.label, v.href])).toEqual([["Cruscotto GLS", "/gls/cruscotto"], ["Carica i file GLS", "/gls/file"], ["Penali e mandati GLS", "/costi/gls/mandati"], ["Costo di un pacco GLS", "/gls/pacco"], ["Costo del personale GLS", "/costi/gls"], ["Tariffa GLS", "/gls/tariffa"], ["Presenze GLS", "/presenze/gls"]]);
    // in Soldi resta quello che vale per tutti e due gli appalti
    expect(menu("soldi").map((v) => v.label)).toEqual(["Quanto ci resta", "Quanto costa una rotta", "Costo del personale Amazon", "Gasolio", "Telepass e Area C"]);
    // nessuna pagina di GLS o di Amazon è rimasta fuori dal menu o in un altro gruppo
    const fuori = GRUPPI.filter((g) => !["amazon", "gls"].includes(g.id)).flatMap((g) => g.voci.map((v) => v.href));
    for (const h of ["/gls/controllo", "/gls/mattina", "/gls/giornata", "/gls/file", "/costi/gls", "/costi/gls/mandati", "/presenze/gls", "/portale-amazon", "/incentivi-peak", "/qualita-amazon", "/costo-pacco", "/fatture-amazon", "/compliance"]) expect(fuori, h).not.toContain(h);
  });
  it("il gruppo si accende sulle sue pagine, anche su quelle che stanno in un'altra cartella", () => {
    const g = menuPer("ADMIN");
    for (const p of ["/gls/controllo", "/gls/mattina", "/gls/giornata", "/gls/file", "/gls/pacco", "/costi/gls", "/costi/gls/mandati", "/presenze/gls", "/presenze/gls/zucchetti"]) expect(gruppoAttivo(p, g)?.id, p).toBe("gls");
    for (const p of ["/portale-amazon", "/portale-amazon/telefono", "/fatture-amazon/contestare", "/fatture-amazon/forecast/storico", "/incentivi-peak", "/qualita-amazon", "/costo-pacco/driver", "/compliance", "/panoramica/amazon"]) expect(gruppoAttivo(p, g)?.id, p).toBe("amazon");
    // le presenze di Amazon, i costi del personale e il costo di una rotta restano dov'erano
    expect(gruppoAttivo("/presenze/verifica", g)?.id).toBe("personale");
    expect(gruppoAttivo("/costi/consuntivo", g)?.id).toBe("soldi");
    expect(gruppoAttivo("/conto-economico/rotta", g)?.id).toBe("soldi");
  });
  it("una voce uscita da un'altra la segue: nascosta quella, nascosta anche lei (nessuno si ritrova una pagina aperta in più)", () => {
    for (const [figlia, madre] of Object.entries(SEGUE)) {
      expect(menuPer("ADMIN", [madre]).flatMap((x) => x.items.map((v) => v.href)), figlia).not.toContain(figlia);
      expect(bloccato(figlia, [madre]), figlia).toBe(true);
      expect(bloccato(`/api${figlia}/qualcosa`, [madre]), figlia).toBe(true);
      expect(bloccato(figlia, []), figlia).toBe(false);
      // la madre è una voce vera, e nasconderne un'altra non tocca la figlia
      expect(GRUPPI.flatMap((x) => x.voci.map((v) => v.href))).toContain(madre);
      expect(bloccato(figlia, ["/users"]), figlia).toBe(false);
    }
    // Ferie e permessi ha una voce sua dal 24/12/2026: resta del solo titolare e segue Buste paga, dov'era prima (non i costi, che ha sopra nell'indirizzo)
    expect(SEGUE["/costi/ferie"]).toBe("/personale-buste"); expect(SOLO_SUPER).toContain("/costi/ferie");
    expect(menuPer("ADMIN", SOLO_SUPER).flatMap((x) => x.items.map((v) => v.href))).not.toContain("/costi/ferie");
    expect(bloccato("/costi/ferie", ["/costi"])).toBe(false);
    // lo Zucchetti di GLS segue Presenze GLS, che segue Presenze
    expect(bloccato("/presenze/gls/zucchetti", ["/presenze"])).toBe(true);
    expect(bloccato("/presenze/gls/zucchetti", ["/presenze/gls"])).toBe(true);
    // nascondere solo la figlia non nasconde la madre
    expect(bloccato("/presenze/verifica", ["/presenze/gls"])).toBe(false);
    expect(bloccato("/costi/gls", ["/gls/file"])).toBe(false);
    // le pagine dei numeri di GLS restano del solo titolare e non chiudono File GLS a chi carica
    expect(SOLO_SUPER).toEqual(expect.arrayContaining(["/gls/controllo", "/gls/mattina", "/gls/giornata"]));
    expect(bloccato("/gls/file", SOLO_SUPER)).toBe(false);
    expect(menu("gls", SOLO_SUPER).map((v) => v.href)).toEqual(["/gls/file", "/costi/gls/mandati", "/gls/pacco", "/costi/gls", "/presenze/gls"]);
  });
  it("sul telefono i due appalti sono tra i quattro pulsanti in basso", () => {
    expect(vociBarra("ADMIN").barra.map((b) => [b.label, b.href])).toEqual([["Oggi", "/inizio"], ["Amazon", "/panoramica/amazon"], ["GLS", "/gls/cruscotto"], ["Soldi", "/panoramica/soldi"]]);
    // chi non vede la panoramica di Amazon né il controllo giornaliero (non è il titolare) apre la prima pagina che vede
    expect(vociBarra("ADMIN", 4, SOLO_SUPER).barra.map((b) => [b.label, b.href])).toEqual([["Oggi", "/inizio"], ["Amazon", "/fatture-amazon/forecast"], ["GLS", "/gls/file"], ["Soldi", "/conto-economico"]]);
    // un ruolo che non ha niente dei due appalti non vede i gruppi
    expect(menuPer("DRIVER").map((g) => g.id)).toEqual(["flotta"]);
  });
  it("la ricerca trova le pagine dei due appalti con le parole di chi lavora", () => {
    const p = pagineCercabili("ADMIN");
    expect(cercaPagine("mandati", p)[0].href).toBe("/costi/gls/mandati");
    expect(cercaPagine("file gls", p)[0].href).toBe("/gls/file");
    expect(cercaPagine("badgebox", p).map((x) => x.href)).toContain("/presenze/gls");
    expect(cercaPagine("zucchetti gls", p).map((x) => x.href)).toContain("/presenze/gls/zucchetti");
    expect(cercaPagine("costa una rotta", p)[0].href).toBe("/conto-economico/rotta");
    expect(cercaPagine("costo pacco gls", p)[0].href).toBe("/gls/pacco");
    expect(cercaPagine("giro portale", p).map((x) => x.href)).toContain("/portale-amazon");
  });
});

describe("barra del telefono", () => {
  it("al massimo 4 gruppi + Menu; tutte le voci restano raggiungibili dal Menu", () => {
    for (const r of RUOLI) {
      const { barra } = vociBarra(r);
      expect(barra.length, r).toBeLessThanOrEqual(4);
      expect(barra.every((b) => vociPer(r).some((v) => v.href === b.href)), r).toBe(true);
    }
    expect(vociBarra("ADMIN").barra.map((b) => b.label)).toEqual(["Oggi", "Amazon", "GLS", "Soldi"]);
  });
  it("Menu attivo quando la pagina non è in un gruppo della barra", () => {
    expect(menuAttivo("/costi/fine-mese", "ADMIN")).toBe(false);
    expect(menuAttivo("/carburante-telepass/q8", "ADMIN")).toBe(false);
    // i documenti per Amazon dal 24/12/2026 stanno in Amazon, che è nella barra
    expect(menuAttivo("/compliance", "ADMIN")).toBe(false);
    for (const p of ["/presenze", "/costi/ferie", "/vehicles", "/panoramica/mezzi", "/caricamenti", "/controlli", "/archivio"]) expect(menuAttivo(p, "ADMIN"), p).toBe(true);
    expect(menuAttivo("/users", "ADMIN")).toBe(true);
  });
  it("pagina iniziale per ruolo", () => {
    // chi vede le rotte contro il forecast (l'amministrazione) atterra su «In breve»; gli altri come prima
    expect(RUOLI.map((r) => paginaIniziale(r))).toEqual(["/inizio", "/dashboard", "/home", "/training", "/vehicles"]);
  });
});

describe("Home: da fare", () => {
  it("prima i percorsi aperti, con passi fatti e prossimo passo", () => {
    const p = (id: string, fatti: boolean[]) => ({ id, titolo: id, passi: stati(fatti.map((f, i) => ({ id: `${id}${i}`, titolo: `p${i}`, fatto: f }))) });
    const d = daFare([p("chiuso", [true, true]), p("aperto", [true, false, false])]);
    expect(d.map((x) => [x.id, x.completo, x.fatti, x.obbligatori, x.prossimo?.titolo])).toEqual([["aperto", false, 1, 3, "p1"], ["chiuso", true, 2, 2, undefined]]);
  });
});

import { cercaPagine, pagineCercabili, PAGINE_INTERNE, GRUPPI as TUTTI } from "@/components/navModel";
describe("ricerca delle pagine", () => {
  it("trova anche le schede interne, senza badare ad accenti e maiuscole", () => {
    const p = pagineCercabili("ADMIN");
    expect(cercaPagine("meta mese", p)[0].href).toBe("/costi/meta-mese");
    expect(cercaPagine("già lavorati", p)[0].href).toBe("/carburante-telepass/storico");
    expect(cercaPagine("GIA LAVORATI", p)[0].href).toBe("/carburante-telepass/storico");
    expect(cercaPagine("verifica tracking", p)[0].href).toBe("/presenze/verifica");
    expect(cercaPagine("telepass", p)[0].href).toBe("/carburante-telepass/telepass");
    expect(cercaPagine("", p)).toEqual([]);
  });
  it("le schede seguono la voce madre: se è nascosta o non permessa, spariscono", () => {
    const nascosta = pagineCercabili("ADMIN", ["/costi"]).map((x) => x.href);
    expect(nascosta).not.toContain("/costi/meta-mese");
    expect(nascosta).toContain("/costi/gls");
    const driver = pagineCercabili("DRIVER").map((x) => x.href);
    expect(driver.some((h) => PAGINE_INTERNE.some((i) => i.href === h))).toBe(false);
    expect(pagineCercabili("STAGISTA").map((x) => x.href)).not.toContain("/presenze/configurazione");
  });
  it("ogni scheda interna appartiene a una voce di menu esistente e non duplica una voce", () => {
    const voci = TUTTI.flatMap((g) => g.voci.map((v) => v.href));
    for (const i of PAGINE_INTERNE) { expect(voci).toContain(i.voce); expect(voci).not.toContain(i.href); }
  });
});

describe("sezioni a schede", () => {
  it("nel menu una sezione è una voce sola che apre la prima pagina visibile", () => {
    const m = comeVoceMenu(menuPer("ADMIN").find((g) => g.id === "flotta")!);
    const t = m.items.filter((v) => v.sez === "telematica");
    expect(t).toHaveLength(1);
    expect(t[0]).toMatchObject({ href: "/telematica/mappa", label: "Dove sono i furgoni", descr: SEZIONI.telematica.descr });
    const senzaMappa = comeVoceMenu(menuPer("ADMIN", ["/telematica/mappa"]).find((g) => g.id === "flotta")!);
    expect(senzaMappa.items.find((v) => v.sez === "telematica")!.href).toBe("/telematica/giornata");
    expect(schedeSezione("ADMIN", [], "telematica").map((v) => v.href)).toContain("/telematica/furgoni-casa");
  });
  it("una sezione con una sola voce visibile resta com'è; i gruppi senza sezioni non cambiano", () => {
    const soldi = comeVoceMenu(menuPer("ADMIN", ["/costi/gls", "/personale-rotta", "/personale-malattia"]).find((g) => g.id === "soldi")!);
    expect(soldi.items.find((v) => v.sez === "costi")!.label).toBe("Costo del personale Amazon");
    const o = menuPer("ADMIN").find((g) => g.id === "gestione")!;
    expect(comeVoceMenu(o)).toBe(o);
  });
});

import { readFileSync } from "node:fs";
import { FUORI_MENU_SUPER, bloccato, nascostiMenu, puoAprire, voceAccesa, voceCorrente } from "@/components/navModel";

/** Giro del sito del 18/12/2026 (docs/ux-guida/GIRO_2026-12-18.md, punti 1–11 e 14): menu più corto, niente pagine perse. */
describe("menu dopo il giro del 18/12/2026", () => {
  const menu = (id: string, nascosti: string[] = []) => comeVoceMenu(menuPer("ADMIN", nascosti).find((g) => g.id === id)!).items;
  const TOLTE = ["/import", "/training", "/training/admin", "/vademecum/18-glossario", "/carburante-telepass", "/carburante-telepass/storico", "/telematica"];
  it("le pagine tolte dal menu non sono più voci, ma si trovano dalla ricerca con lo stesso indirizzo", () => {
    const voci = TUTTI.flatMap((g) => g.voci.map((v) => v.href));
    const cerca = pagineCercabili("ADMIN").map((p) => p.href);
    for (const h of TOLTE) { expect(voci, h).not.toContain(h); expect(PAGINE_INTERNE.some((i) => i.href === h), h).toBe(true); }
    // «Il mio training» è di chi lo segue, non di chi fa da tutor (come prima nel menu)
    for (const h of TOLTE.filter((x) => x !== "/training")) expect(cerca, h).toContain(h);
    expect(cerca).not.toContain("/training");
    expect(pagineCercabili("STAGISTA").map((p) => p.href)).toEqual(expect.arrayContaining(["/training", "/vademecum/18-glossario"]));
    expect(cercaPagine("import iniziale", pagineCercabili("ADMIN"))[0].href).toBe("/import");
    expect(cercaPagine("glossario", pagineCercabili("ADMIN"))[0].href).toBe("/vademecum/18-glossario");
    expect(cercaPagine("ferie rol", pagineCercabili("ADMIN"))[0].href).toBe("/costi/ferie");
    expect(cercaPagine("stato del mese", pagineCercabili("ADMIN"))[0].href).toBe("/carburante-telepass");
    // nessuna voce con «?» nell'indirizzo: i due giri guidati sono una voce sola, che apre la sua pagina
    expect(voci.some((h) => h.includes("?"))).toBe(false);
    expect(menu("aiuto").map((v) => v.label)).toEqual(["Istruzioni", "Corsi", "Tour del sito", "Siti dei fornitori"]);
  });
  it("una pagina tolta dal menu segue la sua voce: permessi, voci nascoste, menu acceso", () => {
    const g = menuPer("ADMIN"), voci = g.flatMap((x) => x.items);
    // nascosta la voce, si chiude anche la pagina (e le sue sottopagine e chiamate)
    expect(bloccato("/carburante-telepass", ["/carburante-telepass/telepass"])).toBe(true);
    expect(bloccato("/api/carburante-telepass/qualcosa", ["/carburante-telepass/telepass"])).toBe(true);
    expect(bloccato("/carburante-telepass/storico", ["/carburante-telepass/anagrafiche"])).toBe(false);
    expect(bloccato("/training/3", ["/corsi"])).toBe(true); expect(bloccato("/import", ["/config"])).toBe(true); expect(bloccato("/import", ["/users"])).toBe(false);
    // il permesso resta il suo: non diventa una pagina di tutti
    expect(puoAprire({ role: "DRIVER" }, "/carburante-telepass")).toBe(false);
    expect(puoAprire({ role: "CONTROLLO" }, "/carburante-telepass")).toBe(true);
    expect(puoAprire({ role: "CONTROLLO", nascosti: ["/carburante-telepass/telepass"] }, "/carburante-telepass/storico")).toBe(false);
    expect(puoAprire({ role: "CONTROLLO" }, "/import")).toBe(false); expect(puoAprire({ role: "ADMIN" }, "/import")).toBe(true);
    expect(puoAprire({ role: "RESP_MEZZI" }, "/training/admin")).toBe(false);
    // nel menu si accende la voce a cui appartiene
    expect(voceCorrente("/import", voci)?.href).toBe("/config");
    expect(voceCorrente("/carburante-telepass/storico", voci)?.href).toBe("/carburante-telepass/telepass");
    expect(gruppoAttivo("/carburante-telepass", g)?.id).toBe("soldi");
    expect(gruppoAttivo("/training/admin", g)?.id).toBe("aiuto");
    // la stagista atterra ancora sul suo training; se le si nascondono i Corsi (la voce del training) non gira a vuoto
    expect(paginaIniziale("STAGISTA")).toBe("/training");
    expect(paginaIniziale("STAGISTA", ["/corsi", "/vehicles"])).toBe("/account");
  });
  it("Mezzi e «File e controlli»: poche voci nel menu, le altre pagine sono schede della sezione", () => {
    expect(menu("flotta").map((v) => v.label)).toEqual(["Bastano i furgoni?", "Elenco dei furgoni", "Stima costi dei mezzi", "Furgoni da restituire", "Dove sono i furgoni", "Telefoni e SIM"]);
    expect(menu("flotta").slice(0, 4).map((v) => v.href)).toEqual(["/panoramica/mezzi", "/vehicles", "/vehicles/costi", "/vehicles/riconsegne"]);
    expect(schedeSezione("ADMIN", [], "mezzi").map((v) => [v.href, v.short ?? v.label])).toEqual([["/vehicles", "Elenco"], ["/orders", "In arrivo"], ["/officine", "Officine"], ["/vehicles/listini", "Listini"], ["/vehicles/aggiorna", "Aggiorna da Lista Targhe"]]);
    expect(menu("controlli").map((v) => v.label)).toEqual(["Carica un file", "Cosa non torna", "File già caricati"]);
    expect(schedeSezione("ADMIN", [], "controlli").map((v) => v.href)).toEqual(["/controlli", "/controlli/anomalie", "/controlli/totali"]);
    expect(schedeSezione("ADMIN", [], "buste").map((v) => [v.href, v.short ?? v.label])).toEqual([["/personale-buste", "Costi, ferie e multe"], ["/personale-buste/archivio", "Cedolini"], ["/personale-buste/controlli", "Controlli"]]);
    // chi vede una sola pagina della sezione (il driver) ha la voce di sempre, senza schede
    expect(comeVoceMenu(menuPer("DRIVER")[0]).items).toMatchObject([{ href: "/vehicles", label: "Elenco dei furgoni" }]);
    expect(schedeSezione("DRIVER", [], "mezzi")).toHaveLength(1);
    // la scheda di un mezzo resta sotto l'elenco; le schede della sezione sono solo nelle pagine che sono schede
    const voci = menuPer("ADMIN").flatMap((x) => x.items);
    expect(voceAttiva("/vehicles/abc123", voci)?.href).toBe("/vehicles");
    expect(readFileSync("src/app/(app)/vehicles/layout.tsx", "utf8")).toContain('soloSu={["/vehicles", "/vehicles/listini", "/vehicles/aggiorna"]}');
    for (const f of ["orders", "officine", "controlli", "personale-buste"]) expect(readFileSync(`src/app/(app)/${f}/layout.tsx`, "utf8"), f).toContain("<SchedeSezione");
  });
  it("Telematica e Telepass: il collegamento GPS appartiene alle Impostazioni, «Telepass del mese» prima scheda; ferie fuori dai costi", () => {
    expect(schedeSezione("ADMIN", [], "telematica").map((v) => v.href)).toEqual(["/telematica/mappa", "/telematica/giornata", "/telematica/mese", "/telematica/furgoni-casa", "/telematica/soste"]);
    // dal 24/12/2026 il collegamento GPS è fuori dal menu: chi cerca un furgone lo scambiava per la mappa. Si trova cercandolo
    expect(menuPer("ADMIN").flatMap((g) => g.items.map((v) => v.href))).not.toContain("/telematica");
    expect(cercaPagine("collegamento gps", pagineCercabili("ADMIN"))[0]).toMatchObject({ href: "/telematica", label: "Collegamento GPS (Targa e FlottaWeb)", gruppo: "Impostazioni" });
    expect(gruppoAttivo("/telematica", menuPer("ADMIN"))?.id).toBe("gestione");
    expect(gruppoAttivo("/telematica/mappa", menuPer("ADMIN"))?.id).toBe("flotta");
    // sulla pagina del collegamento le schede della Telematica non compaiono
    expect(readFileSync("src/app/(app)/telematica/layout.tsx", "utf8")).toContain('<SuPagine tranne={["/telematica"]}>');
    expect(schedeSezione("ADMIN", [], "spese").map((v) => v.href)).toEqual(["/carburante-telepass/telepass", "/carburante-telepass/anagrafiche", "/carburante-telepass/area-c"]);
    expect(menu("soldi").find((v) => v.sez === "spese")!.href).toBe("/carburante-telepass/telepass");
    expect(schedeSezione("ADMIN", [], "costi").map((v) => v.href)).not.toContain("/costi/ferie");
    expect(readFileSync("src/app/(app)/costi/schede.tsx", "utf8")).not.toContain('href: "/costi/ferie"');
    // i collegamenti che prendono il posto delle voci tolte
    const telepass = readFileSync("src/app/(app)/carburante-telepass/telepass/page.tsx", "utf8");
    expect(telepass).toContain('href="/caricamenti"'); expect(telepass).toContain('href="/carburante-telepass/storico"');
    expect(readFileSync("src/app/(app)/personale-buste/page.tsx", "utf8")).toContain('href="/costi/ferie"');
  });
  it("«Situazione per station»: fuori dal menu del super admin, ma si apre e si cerca; gli altri la vedono come prima", () => {
    expect(FUORI_MENU_SUPER).toEqual(["/dashboard"]);
    const titolare = { nascosti: [], fuoriMenu: FUORI_MENU_SUPER };
    expect(menuPer("ADMIN", nascostiMenu(titolare)).flatMap((g) => g.items.map((v) => v.href))).not.toContain("/dashboard");
    expect(bloccato("/dashboard", titolare.nascosti)).toBe(false);
    expect(pagineCercabili("ADMIN", titolare.nascosti).map((p) => p.href)).toContain("/dashboard");
    expect(menuPer("RESP_MEZZI", nascostiMenu({ nascosti: [] })).flatMap((g) => g.items.map((v) => v.href))).toContain("/dashboard");
    // requireUser le mette in `fuoriMenu` (non tra le nascoste, che non si aprono); il guscio disegna il menu senza, la ricerca le tiene
    const auth = readFileSync("src/lib/auth.ts", "utf8"), guscio = readFileSync("src/components/AppShell.tsx", "utf8");
    expect(auth).toContain("fuoriMenu: f?.superAdmin ? FUORI_MENU_SUPER : fuori");
    // «File GLS» fuori dal menu di chi non carica i file: la pagina si protegge da sola, la voce non deve portare a vuoto
    expect(auth).toContain('(await fuoriFileGls(session.id)) ? ["/gls/file"] : []');
    // lo stesso per le pagine di chi fa il giro del portale: gli indirizzi sono voci vere e le quattro pagine chiedono requireGiro
    expect(auth).toContain('(await fuoriGiro(session.id)) ? PAGINE_GIRO : []');
    expect(auth).toContain('const PAGINE_GIRO = ["/portale-amazon", "/incentivi-peak", "/qualita-amazon", "/caricamenti"];');
    const GIRO = ["/portale-amazon", "/incentivi-peak", "/qualita-amazon", "/caricamenti"];
    for (const h of GIRO) expect(voceDi(h), h).toBe(h);
    for (const h of GIRO) expect(readFileSync(`src/app/(app)${h}/page.tsx`, "utf8"), h).toContain("requireGiro()");
    const senzaGiro = menuPer("ADMIN", nascostiMenu({ nascosti: SOLO_SUPER, fuoriMenu: GIRO }));
    expect(comeVoceMenu(senzaGiro.find((g) => g.id === "amazon")!).items.map((v) => v.label)).toEqual(["Rotte previste", "Fatturato, fatture e rimborsi", "Costo di un pacco Amazon", "Documenti da mandare"]);
    expect(comeVoceMenu(senzaGiro.find((g) => g.id === "controlli")!).items.map((v) => v.label)).toEqual(["File già caricati"]);
    expect(menuPer("ADMIN", nascostiMenu({ nascosti: SOLO_SUPER, fuoriMenu: ["/gls/file"] })).find((g) => g.id === "gls")!.items.map((v) => v.href)).toEqual(["/costi/gls/mandati", "/gls/pacco", "/costi/gls", "/presenze/gls"]);
    expect(guscio).toContain("menuPer(user.role, nelMenu)"); expect(guscio).toContain("pagineCercabili(user.role, nascostiElenchi(user))");
  });
  it("nel menu si accende una voce sola: quella della pagina, o quella della sua sezione (punto 14: in Oggi erano accese tutte)", () => {
    const tutti = menuPer("ADMIN"), voci = tutti.flatMap((g) => g.items);
    const accese = (pathname: string, gruppo: string, comeMenu = true) => {
      const g = tutti.find((x) => x.id === gruppo)!, mostrate = (comeMenu ? comeVoceMenu(g) : g).items;
      return mostrate.filter((v) => voceAccesa(v, voceCorrente(pathname, voci), mostrate)).map((v) => v.label);
    };
    expect(accese("/cruscotto", "home")).toEqual(["Tutta l'azienda"]);
    expect(accese("/home", "home")).toEqual(["Da fare"]);
    expect(accese("/dashboard", "home")).toEqual(["Situazione per station"]);
    expect(accese("/panoramica/soldi", "home")).toEqual(["Tutta l'azienda"]);
    // «Bastano i furgoni?» è anche una scheda di «Tutta l'azienda», ma nel menu si accende solo lei, in Mezzi
    expect(accese("/panoramica/mezzi", "flotta")).toEqual(["Bastano i furgoni?"]);
    expect(accese("/panoramica/mezzi", "home")).toEqual([]);
    expect(gruppoAttivo("/panoramica/mezzi", tutti)?.id).toBe("flotta");
    expect(schedeSezione("ADMIN", [], "panoramica").map((v) => v.href)).toContain("/panoramica/mezzi");
    expect(accese("/vehicles/listini", "flotta")).toEqual(["Elenco dei furgoni"]);
    expect(accese("/vehicles/riconsegne", "flotta")).toEqual(["Furgoni da restituire"]);
    expect(accese("/telematica/mese", "flotta")).toEqual(["Dove sono i furgoni"]);
    expect(accese("/controlli/totali", "controlli")).toEqual(["Cosa non torna"]);
    expect(accese("/costi/consuntivo", "soldi")).toEqual(["Costo del personale Amazon"]);
    // le ferie stanno in Persone anche se l'indirizzo comincia con /costi; i cedolini e i controlli accendono Buste paga
    expect(accese("/costi/ferie", "personale")).toEqual(["Ferie e permessi"]); expect(accese("/costi/ferie", "soldi")).toEqual([]);
    for (const p of ["/personale-buste", "/personale-buste/archivio", "/personale-buste/tredicesime", "/personale-buste/controlli"]) expect(accese(p, "personale"), p).toEqual(["Buste paga"]);
    expect(accese("/personale-buste/anagrafica", "personale")).toEqual(["Scheda dei dipendenti"]);
    expect(accese("/costi/gls", "soldi")).toEqual([]);
    expect(accese("/costi/gls", "gls")).toEqual(["Costo del personale GLS"]);
    expect(accese("/cruscotto", "soldi")).toEqual([]);
    // un gruppo disegnato con le voci una per una (Aiuto su PC): accesa solo la pagina, non le sue sorelle di sezione
    expect(accese("/portali", "aiuto", false)).toEqual(["Portali fornitori"]);
    // in tutto il menu, su qualunque pagina: una voce accesa, mai due e mai nessuna
    for (const h of [...voci.map((v) => v.href), ...PAGINE_INTERNE.map((i) => i.href)]) expect(tutti.flatMap((g) => accese(h, g.id)), h).toHaveLength(1);
    // i due menu usano la stessa regola
    const m = readFileSync("src/components/MenuMobile.tsx", "utf8");
    expect(m.match(/voceAccesa\(v, corrente, g\.items\)/g)).toHaveLength(2);
  });
});

import { readdirSync } from "node:fs";
import { nomeVoce, percorsoMenu, scrittaSopra } from "@/components/navModel";

/** Ordine del sito, 23/12/2026 (docs/ux-guida/PROMPT_ordine_sito.md): ogni pagina si trova cercandola, e il suo posto ha un nome solo. */
describe("ordine del sito: ricerca", () => {
  const SOLO_LUI = ["/costo-pacco/driver", "/costo-pacco/collegamento", "/personale-buste/tredicesime"];
  const NUOVE = ["/fatture-amazon/rimborsi/consuntivo", "/fatture-amazon/tagli", "/costo-pacco/qualita", "/corsi/sicurezza", ...SOLO_LUI];
  it("le pagine che erano solo una scheda o un pulsante si trovano, con le parole di chi lavora", () => {
    const p = pagineCercabili("ADMIN"), trova = (q: string) => cercaPagine(q, p).map((x) => x.href);
    for (const h of NUOVE) expect(p.map((x) => x.href), h).toContain(h);
    expect(trova("consuntivo")).toEqual(expect.arrayContaining(["/fatture-amazon/rimborsi/consuntivo", "/costi/consuntivo"]));
    expect(trova("contabilità")).toContain("/fatture-amazon/rimborsi/consuntivo");
    expect(trova("tredicesima")[0]).toBe("/personale-buste/tredicesime");
    expect(trova("tagli")[0]).toBe("/fatture-amazon/tagli");
    expect(trova("sicurezza")).toContain("/corsi/sicurezza");
    // il modo di dire di prima («riconsegne») e i nomi dei file
    expect(trova("riconsegne")).toContain("/vehicles/riconsegne");
    expect(trova("adit")).toContain("/costi/consuntivo");
    expect(trova("harmony")).toContain("/portale-amazon");
    expect(trova("europcar")).toContain("/vehicles/aggiorna");
    expect(trova("punti ciechi")).toContain("/caricamenti");
    // il nome di prima porta ancora alla pagina
    expect(trova("costi del personale")[0]).toBe("/costi");
  });
  it("il nome di prima vale come il titolo: «costi» porta alla pagina, per il titolare e per l'ufficio", () => {
    for (const nascosti of [[], SOLO_SUPER]) {
      const t = cercaPagine("costi", pagineCercabili("ADMIN", nascosti)).map((x) => x.href);
      expect(t.slice(0, 2)).toEqual(["/costi/gls", "/costi"]);
    }
  });
  it("ogni nome di prima porta ancora alla sua pagina, come primo risultato", () => {
    const p = pagineCercabili("ADMIN"), voci = GRUPPI.flatMap((g) => g.voci).filter((v) => v.prima);
    expect(voci.length).toBeGreaterThan(20);
    for (const v of voci) for (const q of [v.prima!, v.prima!.toLowerCase()]) expect(cercaPagine(q, p)[0]?.href, q).toBe(v.href);
    // anche per chi non è il titolare, tra le pagine che apre
    const ufficio = pagineCercabili("ADMIN", SOLO_SUPER);
    for (const v of voci.filter((x) => !SOLO_SUPER.includes(x.href))) expect(cercaPagine(v.prima!, ufficio)[0]?.href, v.prima).toBe(v.href);
    // e il nome nuovo, naturalmente
    for (const v of GRUPPI.flatMap((g) => g.voci)) expect(cercaPagine(v.label, p)[0]?.href, v.label).toBe(v.href);
  });
  it("non si propone una pagina che sta sotto una voce nascosta: aprirla porterebbe altrove", () => {
    const nascosti = ["/fatture-amazon"], p = pagineCercabili("ADMIN", nascosti).map((x) => x.href);
    expect(p).toContain("/fatture-amazon/fatturato");
    for (const h of ["/fatture-amazon/tagli", "/fatture-amazon/tariffe", "/fatture-amazon/contestare"]) { expect(bloccato(h, nascosti), h).toBe(true); expect(p, h).not.toContain(h); }
    // ogni pagina proposta si apre davvero
    expect(p.filter((h) => bloccato(h, nascosti))).toEqual([]);
  });
  it("una scheda riservata non esce nella ricerca di chi non la può aprire, anche se vede la sua voce", () => {
    const ufficio = pagineCercabili("ADMIN", SOLO_SUPER).map((x) => x.href);
    expect(ufficio).toContain("/costo-pacco"); expect(ufficio).toContain("/costo-pacco/qualita"); expect(ufficio).toContain("/fatture-amazon/rimborsi/consuntivo");
    for (const h of SOLO_LUI) expect(ufficio, h).not.toContain(h);
    // chi non può caricare il consuntivo non se lo vede proporre
    const responsabile = pagineCercabili("RESP_MEZZI", SOLO_SUPER).map((x) => x.href);
    expect(responsabile).toContain("/fatture-amazon/tagli"); expect(responsabile).not.toContain("/fatture-amazon/rimborsi/consuntivo");
  });
  it("aggiungerle non ha aperto né chiuso niente: una pagina resta della voce che ha sopra nell'indirizzo", () => {
    expect(bloccato("/costo-pacco/driver", ["/costo-pacco"])).toBe(true);
    expect(bloccato("/corsi/sicurezza", ["/corsi"])).toBe(true);
    expect(bloccato("/fatture-amazon/tagli", ["/fatture-amazon"])).toBe(true);
    expect(puoAprire({ role: "RESP_MEZZI" }, "/costo-pacco/driver")).toBe(false);
  });
});

describe("ordine del sito: un modo solo di dire dove sta una pagina", () => {
  it("il percorso si legge dal menu: gruppo, voce, scheda", () => {
    expect(percorsoMenu("/costi/gls/mandati")).toBe("GLS → Penali e mandati GLS");
    expect(percorsoMenu("/presenze/gls")).toBe("GLS → Presenze GLS");
    expect(percorsoMenu("/carburante-telepass/q8")).toBe("Soldi → Gasolio → Spesa Q8 del mese");
    expect(percorsoMenu("/personale-buste/controlli")).toBe("Persone → Buste paga → Controlli");
    expect(percorsoMenu("/personale-buste/archivio")).toBe("Persone → Buste paga → Cedolini");
    expect(percorsoMenu("/costi/ferie")).toBe("Persone → Ferie e permessi");
    expect(percorsoMenu("/cruscotto")).toBe("Oggi → Tutta l'azienda → Cruscotto");
    // la panoramica dei Mezzi è una voce dei Mezzi, non una scheda di «Tutta l'azienda»
    expect(percorsoMenu("/panoramica/mezzi")).toBe("Mezzi → Bastano i furgoni?");
    // indirizzo con parametri o ancora, pagina interna con il pezzo in più, pagina fuori dal menu
    expect(percorsoMenu("/personale-buste?scheda=organico#std", "Somministrati")).toBe("Persone → Buste paga → Costi, ferie e multe → Somministrati");
    expect(percorsoMenu("/costi/consuntivo", "Consuntivo")).toBe("Soldi → Costo del personale Amazon → Consuntivo");
    expect(percorsoMenu("/telematica")).toBe("Impostazioni → Configurazione");
    expect(percorsoMenu("/import")).toBe("Impostazioni → Configurazione");
    expect(percorsoMenu("/non-esiste")).toBe("/non-esiste");
    expect(percorsoMenu("/vehicles/aggiorna")).toBe("Mezzi → Elenco dei furgoni → Aggiorna da Lista Targhe");
    // la scheda che si chiama come la sua sezione non si ripete
    expect(percorsoMenu("/costi")).toBe("Soldi → Costo del personale Amazon");
  });
  it("il nome della sezione non si ripete nemmeno in forma corta: «Cruscotto GLS → Cruscotto» non si legge", () => {
    expect(percorsoMenu("/gls/cruscotto")).toBe("GLS → Cruscotto GLS");
    expect(percorsoMenu("/vehicles")).toBe("Mezzi → Elenco dei furgoni");
    // una scheda con un nome suo resta
    expect(percorsoMenu("/gls/giornata")).toBe("GLS → Cruscotto GLS → Giornata tipo");
    expect(percorsoMenu("/fatture-amazon/fatturato")).toBe("Amazon → Fatturato, fatture e rimborsi → Fatturato");
  });
  it("la scritta sopra il titolo è «Gruppo · voce»", () => {
    expect(scrittaSopra("/vehicles/costi")).toBe("Mezzi · Stima costi dei mezzi");
    expect(scrittaSopra("/officine")).toBe("Mezzi · Elenco dei furgoni");
    expect(scrittaSopra("/fatture-amazon/rimborsi")).toBe("Amazon · Fatturato, fatture e rimborsi");
    expect(scrittaSopra("/gls/giornata")).toBe("GLS · Cruscotto GLS");
    expect(scrittaSopra("/conto-economico/rotta")).toBe("Soldi · Quanto costa una rotta");
    expect(scrittaSopra("/personale-buste/tredicesime")).toBe("Persone · Buste paga");
    expect(scrittaSopra("/fatture-amazon/fatturato", "DER2")).toBe("Amazon · Fatturato, fatture e rimborsi · DER2");
    expect(scrittaSopra("/costo-pacco", undefined)).toBe("Amazon · Costo di un pacco Amazon");
    expect(scrittaSopra("/non-esiste")).toBeUndefined();
  });
  it("in ogni pagina la scritta sopra il titolo viene dal menu, o dice le stesse parole", () => {
    // portano un dato (cedolino, persona, lezione, documento, station) o sono di chi ha un altro menu (operations)
    const FUORI = ["/personale-buste/anagrafica", "/personale-buste/archivio", "/compliance/riga/[id]", "/dashboard", "/segnala", "/corsi/[corso]/[lezione]", "/corsi/sicurezza/[fermata]", "/corsi/sicurezza/verifica", "/corsi/sicurezza/carte", "/corsi/sicurezza/ripasso"];
    const radice = "src/app/(app)", file = (readdirSync(radice, { recursive: true }) as string[]).filter((f) => f.endsWith(".tsx"));
    let visti = 0;
    for (const f of file) {
      const testo = readFileSync(`${radice}/${f}`, "utf8"), rotta = `/${f.replace(/\/?[^/]+$/, "")}`;
      // l'indirizzo dato all'intestazione è quello della pagina (senza i pezzi variabili)
      for (const m of testo.matchAll(/<PageHeader\s+(?:[a-zA-Z]+=(?:"[^"]*"|\{[^}]*\})\s+)*pagina="([^"]+)"/g)) {
        visti++;
        expect(m[1], f).toBe(rotta.replace(/\/\[.*$/, ""));
        expect(scrittaSopra(m[1]), f).toBeTruthy();
      }
      if (FUORI.includes(rotta)) continue;
      for (const m of testo.matchAll(/eyebrow=(?:"|\{`)([^"`]+)/g)) {
        visti++;
        if (m[1].startsWith("Tracking")) continue;
        const [gruppo, voce] = m[1].split(" · "), giusta = scrittaSopra(rotta)!;
        expect(giusta.startsWith(`${gruppo} · ${voce}`), `${f}: «${m[1]}», nel menu «${giusta}»`).toBe(true);
      }
    }
    expect(visti).toBeGreaterThan(80);
  });
});

/**
 * Regola del menu del 24/12/2026: si tocca una parola e si apre la pagina con quel titolo. La scheda di una sezione tiene il suo nome
 * (intero o corto). Fuori dalla regola, per scelta, solo i titoli che sono già una domanda o un saluto.
 */
describe("il titolo di una pagina è il nome della sua voce", () => {
  const DOMANDE = ["/inizio", "/home", "/cruscotto", "/panoramica", "/panoramica/soldi", "/panoramica/persone", "/panoramica/mezzi", "/panoramica/amazon", "/panoramica/controlli", "/panoramica/station"];
  // l'intestazione sta in un altro file: il piano delle riconsegne e la riunione
  const ALTROVE: Record<string, string> = { "/vehicles/riconsegne": "vehicles/riconsegne/Vista.tsx", "/riunione": "riunione/Riunione.tsx" };
  const leggi = (f: string) => readFileSync(`src/app/(app)/${f}`, "utf8");
  /** Il valore di `title`: una stringa tra virgolette, o quello che c'è tra le graffe (anche con altre graffe dentro). */
  const valore = (s: string): string => {
    if (s[0] === '"') return s.slice(0, s.indexOf('"', 1) + 1);
    let n = 0;
    for (let i = 0; i < s.length; i++) { if (s[i] === "{") n++; else if (s[i] === "}" && --n === 0) return s.slice(0, i + 1); }
    return s;
  };
  /** I titoli scritti in una pagina: tra virgolette, con dentro un dato, scelti da una condizione, o presi dal menu. */
  const titoli = (testo: string): string[] => [
    ...[...testo.matchAll(/<PageHeader\b[\s\S]*?\btitle=(?=["{])/g)].flatMap((m) => {
      const v = valore(testo.slice(m.index! + m[0].length)), dalMenu = v.match(/nomeVoce\("([^"]+)"\)/);
      return dalMenu ? [nomeVoce(dalMenu[1])] : [...v.matchAll(/"([^"]*)"|`([^`$]*)/g)].map((x) => x[1] ?? x[2]);
    }),
    ...[...testo.matchAll(/<h1\b[^>]*>([^<{]+)/g)].map((m) => m[1]),
  ].filter(Boolean);
  const voci = GRUPPI.flatMap((g) => comeVoceMenu({ ...g, items: g.voci }).items.flatMap((v) => (v.contiene ? v.contiene.map((h) => ({ v: g.voci.find((x) => x.href === h)!, scheda: true })) : [{ v, scheda: false }])));
  const daGuardare = voci.filter(({ v }) => !DOMANDE.includes(v.href) && v.href !== "/presenze");
  it.each(daGuardare.map(({ v, scheda }) => [v.href, v.label, scheda ? v.short : undefined] as const))("%s: «%s»", (href, label, corto) => {
    const t = titoli(leggi(ALTROVE[href] ?? `${href.slice(1)}/page.tsx`));
    expect(t.some((x) => x.startsWith(label) || (!!corto && x.startsWith(corto))), `titoli: ${t.join(" | ")}`).toBe(true);
  });
  it("lo stesso nome sta nella linguetta del browser, per le voci che non sono schede", () => {
    const sbagliati = daGuardare.filter((x) => !x.scheda).flatMap(({ v }) => {
      const m = leggi(`${v.href.slice(1)}/page.tsx`).match(/metadata = \{ title: "([^"]*?)(?: — FleetDSP)?" \}/);
      return m && !m[1].startsWith(v.label) ? [`${v.href}: «${m[1]}» invece di «${v.label}»`] : [];
    });
    expect(sbagliati).toEqual([]);
  });
  it("«Presenze Amazon» non ha una pagina sua: apre il primo passo", () => { expect(leggi("presenze/page.tsx")).toContain('redirect("/presenze/archivio")'); });
  it("le eccezioni sono voci vere, e nessuna porta ancora il nome di prima", () => {
    for (const h of DOMANDE) {
      const v = GRUPPI.flatMap((g) => g.voci).find((x) => x.href === h);
      expect(v, h).toBeTruthy();
      const f = `${h.slice(1)}/page.tsx`;
      if (v!.prima) expect(leggi(f), h).not.toMatch(new RegExp(`(?:title=|title: )"${v!.prima}`));
    }
  });
});
