import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { contaLivelli, costiDaDisegnare, corto, fraseAzienda, stimaDetta, meseDaRiga, mesePieno, partiCosto, posto, postoScritto, salute, tacche, ultimiPieni, variazionePct, versoRotta } from "@/domain/panoramica";
import { rigaConto, type Fonte, type VoceCosto } from "@/domain/conto/economico";
import { GRUPPI, PANORAMICA_DI, SEZIONI, SOLO_SUPER, comeVoceMenu, destinazioneGruppo, gruppoAttivo, menuPer, panoramicaDi, schedeSezione, vociBarra } from "@/components/navModel";

const f = (valore: number | null): Fonte => ({ valore, fonte: "prova" });
const costi = (x: Partial<Record<VoceCosto, number | null>>) => ({ personale: f(x.personale ?? null), mezzi: f(x.mezzi ?? null), carburante: f(x.carburante ?? null), pedaggi: f(x.pedaggi ?? null), parcheggi: f(x.parcheggi ?? null), altri: f(x.altri ?? null) });

describe("panoramiche: regole", () => {
  it("un mese del Conto economico diventa un punto senza cambiare i numeri", () => {
    const r = { ...rigaConto("Amazon", f(1000), costi({ personale: 600, mezzi: 100, carburante: 50 })), completezza: { stato: "stima" as const, ricaviFinoAl: null, mancanti: [], stime: ["personale"] } };
    const m = meseDaRiga("2026-10", r);
    expect(m).toMatchObject({ mese: "2026-10", ricavi: 1000, costi: 750, margine: 250, marginePct: 25, stato: "stima", stime: ["personale"], mancanti: [] });
    expect(m.voci.pedaggi).toBeNull();
  });
  it("mancante non è zero: senza nessun costo i costi sono null, e senza ricavi il mese non è pieno", () => {
    const m = meseDaRiga("2026-12", rigaConto("Amazon", f(null), costi({})));
    expect(m.costi).toBeNull();
    expect(m.margine).toBeNull();
    expect(mesePieno(m)).toBe(false);
  });
  it("il confronto è solo tra mesi pieni: un mese parziale o con voci mancanti resta fuori", () => {
    const mesi = [
      { mese: "2026-08", ricavi: 10, stato: "definitivo" as const }, { mese: "2026-09", ricavi: 11, stato: "stima" as const },
      { mese: "2026-10", ricavi: 12, stato: "mancante" as const }, { mese: "2026-11", ricavi: 5, stato: "parziale" as const },
    ];
    const { ultimo, prima } = ultimiPieni(mesi);
    expect(ultimo?.mese).toBe("2026-09");
    expect(prima?.mese).toBe("2026-08");
    expect(ultimiPieni([mesi[3]])).toEqual({ ultimo: null, prima: null });
  });
  it("nell'andamento i costi si disegnano solo nei mesi pieni: un mese parziale non sembra una perdita", () => {
    expect(costiDaDisegnare([
      { stato: "stima", ricavi: 100, costi: 80 }, { stato: "parziale", ricavi: 20, costi: 90 }, { stato: "mancante", ricavi: 100, costi: 10 }, { stato: "definitivo", ricavi: null, costi: 5 },
    ])).toEqual([80, null, null, null]);
  });
  it("variazione: null se manca un dato o la base è zero, mai un numero inventato", () => {
    expect(variazionePct(110, 100)).toBe(10);
    expect(variazionePct(90, 100)).toBe(-10);
    expect(variazionePct(-50, -100)).toBe(50);
    expect(variazionePct(null, 100)).toBeNull();
    expect(variazionePct(100, null)).toBeNull();
    expect(variazionePct(100, 0)).toBeNull();
  });
  it("tacche tonde: da zero per le barre, dal minimo per le linee lontane dallo zero, e coprono sempre il massimo", () => {
    expect(tacche(0, 3_670_000)).toEqual([0, 1_000_000, 2_000_000, 3_000_000, 4_000_000]);
    expect(tacche(-120_000, 570_000)[0]).toBeLessThanOrEqual(-120_000);
    const t = tacche(273, 324, 4, false);
    expect(t[0]).toBeLessThanOrEqual(273);
    expect(t[0]).toBeGreaterThan(200);
    expect(t.at(-1)!).toBeGreaterThanOrEqual(324);
    expect(tacche(0, 0)).toEqual([0]);
    for (const [a, b] of [[0, 7], [0, 943], [0, 1003], [12, 262]]) expect(tacche(a, b).at(-1)!).toBeGreaterThanOrEqual(b);
  });
  it("numeri corti in italiano", () => {
    expect(corto(3_670_839, true)).toBe("3,67 mln €");
    expect(corto(569_860)).toBe("570 mila");
    expect(corto(1500)).toBe("1,5 mila");
    expect(corto(320)).toBe("320");
    expect(corto(-117_419, true)).toBe("−117 mila €");
    expect(corto(null)).toBe("—");
  });
  it("le parti dei costi sommano a 1 e sono in ordine, senza le voci che mancano", () => {
    const m = meseDaRiga("2026-10", rigaConto("Amazon", f(1000), costi({ personale: 600, mezzi: 100, carburante: 300, pedaggi: 0 })));
    const p = partiCosto(m);
    expect(p.map((x) => x.voce)).toEqual(["personale", "carburante", "mezzi"]);
    expect(p.reduce((a, x) => a + x.quota, 0)).toBeCloseTo(1);
    expect(p[0].quota).toBeCloseTo(0.6);
  });
  it("salute di un'area e conteggio dei semafori", () => {
    expect(salute({ rossi: 1, gialli: 5 })).toBe("rosso");
    expect(salute({ rossi: 0, gialli: 2 })).toBe("guarda");
    expect(salute({ rossi: 0, gialli: 0 })).toBe("ok");
    expect(salute({ rossi: 0, gialli: 0, senzaDato: true })).toBe("nd");
    expect(contaLivelli([{ livello: "rosso" }, { livello: "ok" }, { livello: "ok" }, { livello: "nd" }])).toEqual({ ok: 2, guarda: 0, rosso: 1, nd: 1 });
  });
  it("le stime si dicono in parole, e sono quelle che scrive il Conto economico", () => {
    const dati = readFileSync("src/lib/conto/dati.ts", "utf8");
    for (const [scritta, detta] of [["mezzi (canoni, senza danni e multe)", "furgoni (dai canoni, senza danni e multe)"], ["parcheggi (Parametri)", "parcheggi"], ["altri costi (media dei mesi con la contabilità)", "altri costi (media dei mesi prima)"]]) { expect(dati).toContain(scritta); expect(stimaDetta(scritta)).toBe(detta); }
    expect(stimaDetta("personale")).toBe("personale");
  });
  it("la frase dell'azienda dice solo quello che c'è", () => {
    expect(fraseAzienda({ meseNome: "ottobre", marginePct: 15.5, rottePct: -3.6, rossi: 7, puntiCiechi: 24 })).toBe("Amazon, ottobre: ci è rimasto 15,5% dei ricavi. Le rotte di questa settimana sono meno del previsto (−3,6%, tutti i tipi insieme). 7 controlli da sistemare. Mancano 24 dati che dovevano già esserci.");
    expect(fraseAzienda({ meseNome: "novembre", marginePct: 27.3, stima: true, rottePct: null, rossi: 0, puntiCiechi: 0 })).toBe("Amazon, novembre: ci è rimasto 27,3% dei ricavi (una stima: qualche costo non è definitivo). Nessun controllo da sistemare.");
    // con le rotte di una parte sola delle station la percentuale non si dice
    expect(fraseAzienda({ meseNome: null, marginePct: null, rottePct: -87.2, station: { lette: 1, su: 7 }, rossi: null, puntiCiechi: 0 })).toBe("Le rotte della settimana non ci sono ancora per tutte le station.");
    // senza i controlli (non disponibili) la frase non dice «nessun controllo da sistemare»
    expect(fraseAzienda({ meseNome: "ottobre", marginePct: 10, rottePct: null, rossi: null, puntiCiechi: 0 })).toBe("Amazon, ottobre: ci è rimasto 10% dei ricavi.");
    expect(fraseAzienda({ meseNome: null, marginePct: null, rottePct: null, rossi: null, puntiCiechi: 0 })).toBe("");
    expect(fraseAzienda({ meseNome: null, marginePct: null, rottePct: null, rossi: 0, puntiCiechi: 0 })).toBe("Nessun controllo da sistemare.");
    expect(fraseAzienda({ meseNome: "ottobre", marginePct: null, rottePct: 2, rossi: 1, puntiCiechi: 1 })).toBe("Le rotte di questa settimana sono più del previsto (+2%, tutti i tipi insieme). 1 controllo da sistemare. Manca un dato che doveva già esserci.");
  });
});

describe("una station tra le altre", () => {
  const punti = [{ nome: "A", valore: 10 }, { nome: "B", valore: 30 }, { nome: "C", valore: null }, { nome: "D", valore: 20 }, { nome: "E", valore: 30 }];
  it("il posto conta solo le station con il dato; a pari valore, stesso posto", () => {
    expect(posto(punti, "B", "alto")).toEqual({ posto: 1, su: 4 });
    expect(posto(punti, "E", "alto")).toEqual({ posto: 1, su: 4 });
    expect(posto(punti, "D", "alto")).toEqual({ posto: 3, su: 4 });
    expect(posto(punti, "A", "basso")).toEqual({ posto: 1, su: 4 });
    expect(posto(punti, "D", "basso")).toEqual({ posto: 2, su: 4 });
  });
  it("chi non ha il dato non ha un posto: manca, non è ultimo", () => {
    expect(posto(punti, "C", "alto")).toBeNull();
    expect(posto(punti, "Z", "alto")).toBeNull();
    expect(postoScritto(null, "alto")).toBeNull();
  });
  it("in parole, senza dire se è bene o male", () => {
    expect(postoScritto({ posto: 3, su: 7 }, "alto")).toBe("3ª più alta su 7");
    expect(postoScritto({ posto: 1, su: 7 }, "basso")).toBe("la più bassa delle 7");
    expect(postoScritto({ posto: 1, su: 1 }, "alto")).toBeNull();
  });
});

describe("panoramiche: accesso", () => {
  const base = "src/app/(app)/panoramica";
  const cartelle = () => readdirSync(base, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name);
  it("ogni pagina controlla da sé chi la apre: il layout non basta, passando da una scheda all'altra non viene rieseguito", () => {
    const pagine = ["page.tsx", ...cartelle().map((c) => `${c}/page.tsx`)];
    expect(pagine.length).toBeGreaterThanOrEqual(6);
    for (const f of pagine) {
      const t = readFileSync(`${base}/${f}`, "utf8");
      // i Mezzi li vede anche chi ha la Situazione per stazione (senza i costi); tutte le altre solo il super admin
      if (f === "mezzi/page.tsx") expect(t, f).toMatch(/const user = await requireUser\(\);\s+if \(!can\(user, "dashboard\.station"\)\) redirect\("\/"\);/);
      else expect(t, f).toMatch(/await requireSuperAdmin\(\);\s+const d = await datiPanoramica\(\);/);
    }
  });
  it("tutte riservate al super admin anche nel menu, tranne i Mezzi", () => {
    for (const c of cartelle()) { if (c === "mezzi") expect(SOLO_SUPER).not.toContain("/panoramica/mezzi"); else expect(SOLO_SUPER, c).toContain(`/panoramica/${c}`); }
    expect(SOLO_SUPER).toContain("/panoramica");
  });
  it("nella panoramica dei Mezzi i costi stanno solo dentro il blocco del super admin, e i driver non la vedono", () => {
    const t = readFileSync(`${base}/mezzi/page.tsx`, "utf8");
    for (const etichetta of ["Costo dei furgoni per rotta", "Gasolio per rotta, dopo il rimborso"]) expect(t).toMatch(new RegExp(`\\{titolare && <>[\\s\\S]{0,400}${etichetta}|${etichetta}[\\s\\S]{0,2500}<\\/>\\}`));
    expect(t).toMatch(/\{titolare && \(\s+<Riquadro domanda="Dove un furgone costa di più/);
    expect(menuPer("DRIVER").flatMap((g) => g.items.map((v) => v.href))).not.toContain("/panoramica/mezzi");
    expect(menuPer("RESP_MEZZI", SOLO_SUPER).flatMap((g) => g.items.map((v) => v.href))).toContain("/panoramica/mezzi");
  });
});

describe("panoramiche: porte", () => {
  const pagina = (c: string) => readFileSync(`src/app/(app)/panoramica/${c}/page.tsx`, "utf8");
  it("«Resta per ogni rotta» arriva ai mesi dell'anno giusto, con la station scelta", () => {
    expect(versoRotta("2026-11")).toBe("/conto-economico/rotta?cliente=amazon&anno=2026#mesi");
    expect(versoRotta("2025-12", "DER1")).toBe("/conto-economico/rotta?cliente=amazon&ds=DER1&anno=2025#mesi");
    // senza un mese l'anno lo sceglie la pagina di arrivo
    expect(versoRotta(null)).toBe("/conto-economico/rotta?cliente=amazon#mesi");
    expect(readFileSync("src/app/(app)/conto-economico/rotta/page.tsx", "utf8")).toContain('id="mesi"');
    expect(pagina("soldi")).toMatch(/href=\{versoRotta\(ultimo\?\.mese, ds\)\} vai="Vedi quanto costa una rotta"/);
  });
  it("i DNR per driver aprono la pagina dei driver, e lo stato del mese lascia il posto a Caricamenti", () => {
    expect(pagina("amazon")).toContain('{ href: "/costo-pacco/driver", testo: "Pacchi non ricevuti (DNR), autista per autista" }');
    expect(pagina("station")).toContain("{ href: `/costo-pacco/driver?ds=${ds}`, testo: \"Pacchi non ricevuti (DNR), autista per autista\" }");
    expect(pagina("soldi")).not.toContain('href: "/carburante-telepass",');
    expect(pagina("soldi")).toContain('href: "/caricamenti?sezione=registro#registro-mezzi"');
    expect(pagina("soldi")).toContain('{ href: "/controlli/anomalie", titolo: "Anomalie dei numeri per rotta"');
  });
  it("«Stima costi dei mezzi» solo a chi lo apre davvero (ruolo ADMIN)", () => {
    expect(pagina("mezzi")).toMatch(/user\.role === "ADMIN" \? \[\{ href: "\/vehicles\/costi"/);
    expect(readFileSync("src/app/(app)/vehicles/costi/page.tsx", "utf8")).toContain('if (user.role !== "ADMIN") redirect("/vehicles");');
  });
});

describe("panoramiche: menu", () => {
  it("una voce sola nel menu, «Tutta l'azienda» con il Cruscotto davanti (24/12/2026); in Oggi prima «Come va», poi i numeri per la riunione", () => {
    const voci = GRUPPI.find((g) => g.id === "home")!.voci;
    expect(voci.slice(0, 2).map((v) => v.href)).toEqual(["/inizio", "/riunione"]);
    const pan = voci.filter((v) => v.sez === "panoramica").map((v) => v.href);
    expect(pan).toEqual(["/cruscotto", "/panoramica", "/panoramica/soldi", "/panoramica/persone", "/panoramica/amazon", "/panoramica/controlli", "/panoramica/station"]);
    expect(SEZIONI.panoramica.label).toBe("Tutta l'azienda");
    expect(comeVoceMenu(menuPer("ADMIN").find((g) => g.id === "home")!).items.map((v) => v.label)).toEqual(["Come va", "Numeri per la riunione", "Da fare", "Tutta l'azienda", "Situazione per station"]);
    // quella dei Mezzi ha la sua voce nel gruppo dei Mezzi, e resta una scheda delle altre
    expect(GRUPPI.find((g) => g.id === "flotta")!.voci.filter((v) => v.sez === "panoramica").map((v) => v.href)).toEqual(["/panoramica/mezzi"]);
    expect(schedeSezione("ADMIN", [], "panoramica")).toHaveLength(8);
  });
  it("sul telefono i gruppi aprono la loro panoramica; chi non la vede apre la prima voce, come prima", () => {
    const tutti = menuPer("ADMIN"), di = (id: string, g = tutti) => destinazioneGruppo(g.find((x) => x.id === id)!, g);
    expect(di("home")).toBe("/inizio");
    expect(di("personale")).toBe("/panoramica/persone");
    expect(di("flotta")).toBe("/panoramica/mezzi");
    expect(di("soldi")).toBe("/panoramica/soldi");
    expect(di("amazon")).toBe("/panoramica/amazon");
    // GLS non ha una panoramica: apre il cruscotto GLS
    expect(di("gls")).toBe("/gls/cruscotto");
    expect(vociBarra("ADMIN").barra.map((b) => b.href)).toEqual(["/inizio", "/panoramica/amazon", "/gls/cruscotto", "/panoramica/soldi"]);
    // un admin che non è il titolare: solo i Mezzi hanno la panoramica
    const altri = menuPer("ADMIN", SOLO_SUPER);
    expect(di("home", altri)).toBe("/inizio");
    expect(di("flotta", altri)).toBe("/panoramica/mezzi");
    expect(di("soldi", altri)).toBe(altri.find((g) => g.id === "soldi")!.items[0].href);
    // la panoramica di un gruppo accende quel gruppo nel menu
    expect(gruppoAttivo("/panoramica/soldi", tutti)?.id).toBe("soldi");
    expect(gruppoAttivo("/panoramica", tutti)?.id).toBe("home");
    expect(gruppoAttivo("/cruscotto", tutti)?.id).toBe("home");
  });
  it("costo del personale e carburante: una sezione sola ciascuno, con dentro le pagine spostate (stessi indirizzi)", () => {
    const soldi = GRUPPI.find((g) => g.id === "soldi")!.voci;
    // il costo del personale di GLS dal 23/12/2026 sta nel gruppo GLS (resta tra le schede della pagina, che sono un elenco a parte)
    expect(soldi.filter((v) => v.sez === "costi").map((v) => v.href)).toEqual(["/costi", "/personale-rotta", "/personale-malattia"]);
    expect(soldi.filter((v) => v.sez === "carburante").map((v) => v.href)).toEqual(["/fatture-amazon/carburante", "/carburante-telepass/q8", "/carburante-telepass/tessere", "/telematica/carburante"]);
    expect(GRUPPI.find((g) => g.id === "personale")!.voci.some((v) => v.href === "/personale-malattia")).toBe(false);
    expect(GRUPPI.find((g) => g.id === "flotta")!.voci.some((v) => v.href === "/telematica/carburante")).toBe(false);
    expect(SEZIONI.carburante).toBeTruthy();
  });
  it("il pulsante di un gruppo sul telefono porta a una panoramica che esiste, solo per chi la vede; nel menu la riga «In una schermata» non c'è più", () => {
    const tutte = GRUPPI.flatMap((g) => g.voci.map((v) => v.href));
    for (const [gruppo, href] of Object.entries(PANORAMICA_DI)) { expect(GRUPPI.some((g) => g.id === gruppo)).toBe(true); expect(tutte).toContain(href); }
    expect(panoramicaDi("soldi", menuPer("ADMIN"))).toBe("/panoramica/soldi");
    expect(panoramicaDi("soldi", menuPer("ADMIN", SOLO_SUPER))).toBeNull();
    expect(panoramicaDi("aiuto", menuPer("ADMIN"))).toBeNull();
    expect(readFileSync("src/components/MenuMobile.tsx", "utf8")).not.toMatch(/In una schermata|panoramicaDi/);
  });
});
