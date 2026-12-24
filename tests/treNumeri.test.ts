import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { previsteGiorno } from "@/domain/forecast/previsteGiorno";
import type { FileVersione, RigaStorico } from "@/domain/forecast/storico";
import { costoDaElaborazioni } from "@/domain/telepass/costoStation";
import { recapVoce, type RecapVoce, type RigaClassificata, type VoceRimborso } from "@/domain/fatture/rimborsi";
import { assenteNelTelepass, contoInBreve, notaParziale, righeRecapExcel, rispostaVoce, vocePerAnno } from "@/app/(app)/fatture-amazon/rimborsi/sintesi";
import { volumiPerMese } from "@/domain/gls/volumi";
import { pacchiPerMese } from "@/domain/gls/perPacco";
import { puoAprire, SOLO_SUPER } from "@/components/navModel";

/** Tre numeri portati alla regola del resto del sito (titolare 24/12/2026). Dati inventati. */
const sorgente = (p: string) => readFileSync(`src/${p}`, "utf8");

describe("Giornata di consegna: rotte previste come «In breve» e Dati Amazon", () => {
  const G = "2030-11-20";
  const nd = (id: string, versione: string, da = "2030-11-10", a = "2030-11-30"): FileVersione => ({ id, linea: "ND", versione, caricatoIl: `${versione}T08:00:00Z`, intervalli: { DVN1: { da, a }, DVN5: { da, a } } });
  const sd = { ...nd("sd", "2030-11-10"), linea: "SD" };
  const riga = (fileId: string, classe: string, routes: number, cycle = "", station = "DVN1", data = G): RigaStorico => ({ fileId, data, station, cycle, classe, routes });
  it("next e same day insieme, il più grande dei due giri del pomeriggio, station figlie dentro la loro", () => {
    const righe = [riga("nd", "ND_X", 40), riga("nd", "ND_X", 10, "", "DVN5"), riga("nd", "ND_CARGOBIKE", 4), riga("sd", "SD_A", 3, "CYCLE_SD_A"), riga("sd", "SD_B", 5, "CYCLE_SD_B"), riga("sd", "SD_C", 8, "CYCLE_SD_C"), riga("nd", "ND_X", 99, "", "DER1"), riga("nd", "ND_X", 99, "", "DVN1", "2030-11-21")];
    const files = [nd("nd", "2030-11-10"), sd];
    expect(previsteGiorno(files, righe, "DVN1", G)).toEqual({ rotte: 65, conFurgone: 61 });
    expect(previsteGiorno(files, righe, "DVN5", G)).toEqual({ rotte: 65, conFurgone: 61 });
  });
  it("vale la versione più alta che copre il giorno, non l'ultimo file caricato", () => {
    const vecchio = { ...nd("v1", "2030-11-03"), caricatoIl: "2030-11-25T08:00:00Z" }, nuovo = nd("v2", "2030-11-10");
    const righe = [riga("v1", "ND_X", 10), riga("v2", "ND_X", 30)];
    expect(previsteGiorno([vecchio, nuovo], righe, "DVN1", G)?.rotte).toBe(30);
    expect(previsteGiorno([vecchio, { ...nuovo, intervalli: { DVN1: { da: "2030-11-10", a: "2030-11-19" } } }], [righe[0]], "DVN1", G)?.rotte).toBe(10);
  });
  it("un giorno coperto senza righe è zero; un giorno (o una station) che nessun file copre manca", () => {
    const vecchio = nd("v1", "2030-11-03");
    expect(previsteGiorno([vecchio, nd("v2", "2030-11-10")], [riga("v1", "ND_X", 10)], "DVN1", G)).toEqual({ rotte: 0, conFurgone: 0 });
    expect(previsteGiorno([vecchio], [], "DVN1", "2030-12-15")).toBeNull();
    expect(previsteGiorno([vecchio], [], "GLS", G)).toBeNull();
  });
  it("la legge solo la pagina: il controllo delle 20 usa datiGiornata, che non tocca il forecast", () => {
    const s = sorgente("lib/telematica/giornata.ts"), dati = s.slice(s.indexOf("export async function datiGiornata"));
    expect(dati).not.toMatch(/forecast/i);
    expect(sorgente("lib/telematica/notti.ts")).not.toContain("previsteDelGiorno");
    const c = sorgente("app/(app)/telematica/giornata/GiornataClient.tsx");
    expect(c).toContain('titolo="Driver con una rotta, dai pacchi"');
    expect(c).not.toContain("Rotte Amazon fatte");
  });
});

describe("Pedaggi: Rimborsi e Conto economico con la stessa regola", () => {
  const tp = new Map<string, Record<string, number>>([["2030-05", { AA1: 100.004, BB2: 50 }], ["2030-06", { AA1: 80 }]]);
  it("assente nel mese = manca; mai vista = zero vero; mese non elaborato = manca", () => {
    expect(costoDaElaborazioni(tp, "2030-05", "AA1", "Telepass")).toEqual({ valore: 100, fonte: "Telepass" });
    expect(costoDaElaborazioni(tp, "2030-06", "BB2", "Telepass")).toEqual({ valore: null, fonte: "Telepass BB2: la station non c'è nell'elaborazione del mese" });
    expect(costoDaElaborazioni(tp, "2030-06", "CC3", "Telepass")).toEqual({ valore: 0, fonte: "Telepass: la station non compare in nessuna elaborazione (nessun dispositivo)" });
    expect(costoDaElaborazioni(tp, "2030-07", "CC3", "Telepass")).toEqual({ valore: null, fonte: "Telepass non elaborato" });
  });
  it("la usano tutti e due", () => {
    for (const f of ["lib/conto/dati.ts", "app/(app)/fatture-amazon/rimborsi/dati.ts"]) expect(sorgente(f)).toContain("costoDaElaborazioni(");
  });

  const DS = ["AA1", "BB2", "CC3"];
  const recap = (voce: VoceRimborso, mese: string, rimborsi: number[], costi: (number | null)[], solo: boolean, ds = DS) => {
    const righe = rimborsi.map((avere, i): RigaClassificata => ({ numero: `INV-${i}`, ds: ds[i], data: `${mese}-05`, descrizione: "", quantita: 1, avere, voce, mese, storno: false }));
    return recapVoce(voce, mese, righe, (d) => costi[ds.indexOf(d)], "Telepass: x.csv", ds, solo);
  };
  const parz = recap("PEDAGGI", "2030-06", [90, 40, 0], [80, null, 0], true);
  it("il totale confronta solo le station con il costo e lo dice; il rimborsato resta la somma della colonna", () => {
    expect(parz.perDs.BB2).toMatchObject({ costo: null, rimborsato: 40, differenza: null });
    expect(parz.totale).toMatchObject({ costo: 80, rimborsato: 130, differenza: 10 });
    expect(parz.parziale).toEqual({ mancano: ["BB2"], rimborsato: 90 });
    expect(notaParziale(parz)).toBe("Il totale è parziale: mancano i pedaggi di BB2, che nel Telepass del mese non c'è (il dato manca, non è zero). La differenza confronta solo le altre station: 90 € rimborsati contro 80 € spesi.");
    expect(rispostaVoce(parz, { fattureMese: true, fattureMeseDopo: true }).testo).toBe("Non si può ancora dire: manca il nostro costo di BB2.");
  });
  it("nella riga a sezione chiusa costo e rimborsato sono delle stesse station, come la differenza", () => {
    expect(contoInBreve(parz)).toBe("Nostro costo 80,00 €, rimborsato 90,00 € (conto senza BB2).");
    expect(contoInBreve(recap("PEDAGGI", "2030-05", [90, 40, 0], [80, 50, 0], true))).toBe("Nostro costo 130,00 €, rimborsato 130,00 €.");
    expect(contoInBreve(recap("CARBURANTE", "2030-06", [90, 40, 0], [80, null, 0], false))).toBe("Nostro costo 80,00 €, rimborsato 130,00 €.");
    expect(contoInBreve(recap("TRAINING", "2030-06", [80, 0, 0], [null, null, null], false))).toBe("Atteso —, rimborsato 80,00 €.");
  });
  it("tutte con il costo, o nessuna: niente parziale", () => {
    const tutte = recap("PEDAGGI", "2030-05", [90, 40, 0], [80, 50, 0], true);
    expect(tutte.parziale).toBeUndefined();
    expect(tutte.totale.differenza).toBe(0);
    expect(notaParziale(tutte)).toBeNull();
    const nessuna = recap("PEDAGGI", "2030-07", [90, 40, 0], [null, null, null], true);
    expect(nessuna.parziale).toBeUndefined();
    expect(nessuna.totale).toMatchObject({ costo: null, differenza: null, rimborsato: 130 });
  });
  it("le altre voci restano com'erano, anche dove il costo di una station manca", () => {
    const c = recap("CARBURANTE", "2030-06", [90, 40, 0], [80, null, 0], false);
    expect(c.totale).toMatchObject({ costo: 80, rimborsato: 130, differenza: 50 });
    expect(c).not.toHaveProperty("parziale");
    expect((sorgente("app/(app)/fatture-amazon/rimborsi/dati.ts").match(/dsList, true\)/g) ?? []).length).toBe(1);
  });
  it("l'anno: i mesi parziali contano solo le station confrontate, e si sa quali sono", () => {
    const mesi: RecapVoce[] = [recap("PEDAGGI", "2030-05", [90, 40, 0], [80, 50, 0], true), parz, recap("PEDAGGI", "2030-07", [5, 0, 0], [null, null, null], true)];
    expect(vocePerAnno(mesi)).toEqual({ costo: 210, rimborsato: 265, differenza: 10, parziali: [{ mese: "2030-06", mancano: ["BB2"] }] });
    expect(vocePerAnno([mesi[2]])).toEqual({ costo: null, rimborsato: 5, differenza: null, parziali: [] });
  });
  it("nell'Excel la station che manca ha le celle vuote e il perché", () => {
    const { righe } = righeRecapExcel([{ mese: "2030-06", recap: [parz], nonLette: {} }]);
    expect(righe[1].slice(2, 6)).toEqual(["BB2", null, 40, null]);
    expect(righe[1][7]).toBe("Telepass: x.csv — BB2 non c'è nell'elaborazione del mese: il costo manca, non è zero");
    expect(righe[0][7]).toBe("Telepass: x.csv");
  });
  it("il perché c'è anche per chi vede una station sola, dove il totale non può essere parziale", () => {
    const una = recap("PEDAGGI", "2030-06", [40], [null], true, ["BB2"]);
    expect(una.parziale).toBeUndefined();
    expect(righeRecapExcel([{ mese: "2030-06", recap: [una], nonLette: {} }]).righe[0].slice(2)).toEqual(["BB2", null, 40, null, "INV-0", "Telepass: x.csv — BB2 non c'è nell'elaborazione del mese: il costo manca, non è zero"]);
    // mese non elaborato: la fonte lo dice già da sola; le altre voci non c'entrano
    expect(assenteNelTelepass({ ...una, notaCosto: "Telepass del mese non elaborato" }, "BB2")).toBe(false);
    expect(assenteNelTelepass({ ...una, voce: "CARBURANTE" }, "BB2")).toBe(false);
    expect(assenteNelTelepass(parz, "AA1")).toBe(false);
  });
});

describe("Mandati GLS: gli stessi volumi del controllo giornaliero", () => {
  const g = (data: string, affidate: number, consegnate: number, ritiriFatti: number, ritiriNonFatti: number) => ({ data, affidate, consegnate, ritiriFatti, ritiriNonFatti });
  const giorni = [g("2030-06-03", 10, 8, 2, 1), g("2030-05-02", 100, 90, 20, 5), g("2030-05-03", 50, 45, 10, 0)];
  it("somma per mese, sanzioni a parte; affidate e consegnate come nel costo per pacco", () => {
    const v = volumiPerMese(giorni, [{ mese: "2030-05", tot: 12.346, n: 2 }]);
    expect(v).toEqual([{ mese: "2030-05", affidate: 150, consegnate: 135, ritiriFatti: 30, ritiriNonFatti: 5, sanzioni: 12.35, nSanzioni: 2 }, { mese: "2030-06", affidate: 10, consegnate: 8, ritiriFatti: 2, ritiriNonFatti: 1, sanzioni: 0, nSanzioni: 0 }]);
    expect(pacchiPerMese(giorni).map((p) => [p.affidati, p.consegnati, p.ritiri])).toEqual(v.map((x) => [x.affidate, x.consegnate, x.ritiriFatti]));
  });
  it("vengono da totaliMandato; la colonna si chiama ancora «Resa»; il controllo giornaliero si apre solo a chi può", () => {
    const l = sorgente("lib/gls/controllo.ts"), v = l.slice(l.indexOf("export async function volumiGls"), l.indexOf("export type DatiControlloGls"));
    expect(v).toContain("totaliMandato()");
    expect(v).not.toContain("MandatoRiga");
    const p = sorgente("app/(app)/costi/gls/mandati/page.tsx");
    expect(p).toContain(">Resa</ThSpiegato>");
    expect(p).toContain("puoControllo ? <Link href={`/gls/controllo?mese=${r.mese}`}");
    expect(puoAprire({ role: "ADMIN" }, "/gls/controllo")).toBe(true);
    expect(puoAprire({ role: "ADMIN", nascosti: SOLO_SUPER }, "/gls/controllo")).toBe(false);
  });
});
