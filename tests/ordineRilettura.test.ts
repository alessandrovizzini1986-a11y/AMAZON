import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { totaliDelleVoci } from "@/app/(app)/personale-buste/archivio/sintesi";
import { rispostaDati } from "@/app/(app)/costo-pacco/qualita/sintesi";
import { rispostaCarburante } from "@/app/(app)/fatture-amazon/carburante/sintesi";
import { carburanteKm } from "@/domain/fatture/carburanteKm";
import { cosaResta, percorsoTelepass } from "@/domain/percorsi/percorso";
import { nascostiElenchi } from "@/components/navModel";

/** I difetti trovati dalla rilettura finale dell'ordine del sito (24/12/2026). */
describe("rilettura finale", () => {
  it("archivio buste, totali per voce: Amazon e GLS su due righe, una sola con la station scelta o senza GLS", () => {
    const v = [{ competenze: 100, trattenute: 10, compGls: 30, trattGls: 0 }, { competenze: 0, trattenute: 8, compGls: 0, trattGls: 3 }];
    expect(totaliDelleVoci(v, "")).toEqual([{ nome: "Totale Amazon", voci: null, competenze: 70, trattenute: 15 }, { nome: "Totale GLS", voci: null, competenze: 30, trattenute: 3 }]);
    expect(totaliDelleVoci(v, "GLS")).toHaveLength(1);
    expect(totaliDelleVoci(v.map((x) => ({ ...x, compGls: 0, trattGls: 0 })), "")).toEqual([{ nome: "Totale", voci: 2, competenze: 100, trattenute: 18 }]);
  });
  it("dati del portale fermi: mai il «Sì» verde sulle ultime quattro settimane", () => {
    expect(rispostaDati([], "2026-10-24", "20/11/2026")).toMatchObject({ torna: false, frase: "Sì: mancano i giorni dopo il 20/11/2026. Nelle 4 settimane prima i dati tornano." });
    expect(rispostaDati([], "2026-10-24", null)).toMatchObject({ torna: true });
  });
  it("carburante: una lettura non riuscita non è una fattura che manca", () => {
    const c = carburanteKm("2030-11", [], [], [], {}, ["DER1"]);
    expect(rispostaCarburante(c, [], null, "2030-11-30", "la spesa Q8")).toEqual({ stato: "non-so", testo: "Non te lo so dire: non riesco a leggere la spesa Q8. Ricarica la pagina." });
  });
  it("Telepass e Q8 fatti con anomalie: la fascia le nomina, come «Stato del mese»", () => {
    const fatto = { stato: "FATTO" as const, il: "02/12/2026" }, base = { mese: "2026-11", oggi: "2026-12-24", anagrafiche: { telepass: null, fuelcard: null }, telepass: fatto, q8: fatto };
    expect(cosaResta(percorsoTelepass({ ...base, anomalie: { telepass: 2, q8: 0 } }))).toEqual(["2 casi da guardare nel file di Telepass"]);
    expect(cosaResta(percorsoTelepass({ ...base, telepass: { stato: "DA_FARE" }, anomalie: { telepass: 2, q8: 1 } }))).toEqual(["1 caso da guardare nel file di Q8"]);
    expect(cosaResta(percorsoTelepass(base))).toEqual([]);
  });
  it("gli elenchi non propongono le pagine che rimandano indietro; al super admin sì, sono solo fuori dal menu", () => {
    const u = { nascosti: ["/a"], fuoriMenu: ["/portale-amazon"] };
    expect(nascostiElenchi(u)).toEqual(["/a", "/portale-amazon"]);
    expect(nascostiElenchi({ ...u, superAdmin: true })).toEqual(["/a"]);
    for (const f of ["src/components/AppShell.tsx", "src/app/(app)/home/page.tsx", "src/lib/assistente/strumenti.ts"]) expect(readFileSync(f, "utf8"), f).toContain("nascostiElenchi(user)");
  });
  it("«Dopo le buste» è una sezione sola: chi l'ha aperta mentre si legge non la vede richiudersi", () => {
    const s = readFileSync("src/app/(app)/personale-buste/DopoLeBuste.tsx", "utf8");
    expect(s.match(/<Esplodi /g)).toHaveLength(1);
    expect(s).toMatch(/<Esplodi [^\n]*<Suspense/);
  });
});
