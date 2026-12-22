import { describe, it, expect } from "vitest";
import fs from "node:fs";
import { can } from "@/lib/rbac";
import { bloccato, menuPer, paginaIniziale } from "@/components/navModel";
import { codiciOperations, fileDiOperations, pacchiPerOperations, soloOperations, stationsOperations, stessoPeriodo, trovateDiOperations } from "@/domain/presenze/operations";
import { esitiPerStation, fraseStation, fraseTutte, meseDaControllare } from "@/domain/presenze/zucchettiOps";
import type { EsitoFineMese } from "@/domain/presenze/controlloFineMese";
import { passiOperations } from "@/content/tourOperations";
import { puoUsareAssistente } from "@/domain/assistente";

// Richiesta n. 10 del sito (21/12/2026): il ruolo Operations vede solo i tracking delle sue station. Dati inventati.
const leggi = (p: string) => fs.readFileSync(p, "utf8");
describe("ruolo Operations: cosa apre", () => {
  it("le tre pagine dei tracking (con il controllo Zucchetti), i messaggi all'ufficio e il proprio account; il resto no", () => {
    for (const p of ["/presenze/archivio", "/presenze/verifica", "/presenze/fine-mese", "/segnala", "/account", "/api/presenze/condivisi/abc/0", "/api/presenze/csv-amazon", "/api/segnala/xyz"]) expect(soloOperations(p), p).toBe(true);
    for (const p of ["/", "/presenze", "/presenze/fine-mese-vecchio", "/presenze/esecuzioni/abc", "/api/presenze/promemoria", "/presenze/configurazione", "/presenze/settimanale", "/presenze/gls", "/cruscotto", "/users", "/richieste", "/api/richieste/x", "/api/cerca", "/presenze/archivio-vecchio", "/costi", "/api/portale-amazon/rotte-forecast"]) expect(soloOperations(p), p).toBe(false);
  });
  it("non ha i permessi dell'ufficio: nessuna azione di fine mese, MOG o configurazione gli risponde", () => {
    const u = { role: "OPERATIONS" as const };
    for (const a of ["presenze.view", "presenze.run", "presenze.config", "costi.view", "costi.run", "users.manage", "home.view", "vehicle.view", "vademecum.view"] as const) expect(can(u, a), a).toBe(false);
    expect(can(u, "presenze.station")).toBe(true);
    expect(can(u, "segnala.invia")).toBe(true);
    // e nessun altro ruolo ha i suoi (l'ufficio passa dai suoi permessi di sempre)
    for (const role of ["ADMIN", "CONTROLLO", "RESP_MEZZI", "DRIVER", "STAGISTA", "COMPLIANCE"] as const) expect(can({ role }, "presenze.station"), role).toBe(false);
  });
  it("niente assistente: scrive all'ufficio dalla sua pagina", () => {
    expect(puoUsareAssistente("OPERATIONS")).toBe(false);
    expect(leggi("src/app/(app)/segnala/actions.ts")).not.toMatch(/anthropic|assistente\//i);
  });
  it("menu: quattro collegamenti diretti, e la pagina d'ingresso è l'archivio", () => {
    const m = menuPer("OPERATIONS");
    expect(m.map((g) => g.items.map((i) => i.href))).toEqual([["/presenze/archivio"], ["/presenze/verifica"], ["/presenze/fine-mese"], ["/segnala"]]);
    expect(paginaIniziale("OPERATIONS")).toBe("/presenze/archivio");
  });
  it("chi ha «Presenze» nascosta non riapre le due pagine: non sono voci di menu a sé", () => {
    expect(bloccato("/presenze/archivio", ["/presenze"])).toBe(true);
    expect(bloccato("/presenze/verifica", ["/presenze"])).toBe(true);
    expect(bloccato("/presenze/fine-mese", ["/presenze"])).toBe(true);
    expect(bloccato("/api/presenze/csv-amazon", ["/presenze"])).toBe(true);
  });
});

describe("ruolo Operations: solo le sue station", () => {
  const mie = ["DER1", "DER2"];
  it("le station della scheda: solo le nostre 7, senza doppioni", () => {
    expect(stationsOperations(["der2", "DER1", "DER1", "XXX9", " dlz2 "])).toEqual(["DER1", "DER2", "DLZ2"]);
    expect(stationsOperations(null)).toEqual([]);
  });
  it("file: solo i tracking e gli export Zucchetti delle sue station (niente CSV Amazon, niente altre station)", () => {
    expect(fileDiOperations({ kind: "TRACKING", station: "DER1" }, mie)).toBe(true);
    expect(fileDiOperations({ kind: "TRACKING", station: "DLO2" }, mie)).toBe(false);
    // dal 22/12/2026 anche l'export Zucchetti, per il controllo di fine mese: sempre e solo delle sue station
    expect(fileDiOperations({ kind: "ZUCCHETTI", station: "DER1" }, mie)).toBe(true);
    expect(fileDiOperations({ kind: "ZUCCHETTI", station: "DLO2" }, mie)).toBe(false);
    expect(fileDiOperations({ kind: "ZUCCHETTI", station: null }, mie)).toBe(false);
    expect(fileDiOperations({ kind: "FLEX", station: null }, mie)).toBe(false);
    expect(fileDiOperations({ kind: "FLEX", station: "DER1" }, mie)).toBe(false);
    // e le tre porte del server usano la stessa regola: elenco, scarico dei pezzi, caricamento
    expect(leggi("src/lib/presenze/condivisiServer.ts")).toMatch(/kind: \{ in: KIND_OPERATIONS \}, station: \{ in: accesso\.stations \}/);
    expect(leggi("src/app/api/presenze/condivisi/[hash]/[n]/route.ts")).toMatch(/kind: \{ in: KIND_OPERATIONS \}, station: \{ in: accesso\.stations \}/);
    expect(leggi("src/lib/presenze/condivisiServer.ts")).toMatch(/!accesso\.tutte && !fileDiOperations\(t, accesso\.stations\)/);
  });
  it("richieste: via quelle di altre station, e una «in rotta ma non nel tracking» non nasce dalla sua verifica", () => {
    const r = (station: string, tipo: string, n = 1) => ({ chiave: `2026-12|${station}|SIC|ID${n}|${tipo}|2026-12-0${n}`, station, tipo });
    const trovate = [r("DER1", "+1"), r("DER1", "A", 2), r("DER1", "A", 3), r("DLO2", "H"), { ...r("DER2", "H"), chiave: "2026-12|DLO2|SIC|ID1|H|2026-12-01" }];
    const gia = new Set([r("DER1", "A", 3).chiave]);
    expect(trovateDiOperations(trovate, mie, gia).map((x) => x.chiave)).toEqual([r("DER1", "+1").chiave, r("DER1", "A", 3).chiave]);
  });
  it("pacchi di Amazon: le sue station per intero; delle altre solo chi ha lavorato anche nelle sue", () => {
    const righe = [
      { station: "DER1", nome: "Rossi Mario", driverId: "A1", pacchi: 100 },
      { station: "DLO2", nome: "Rossi Mario", driverId: "A1", pacchi: 90 }, // suo driver in prestito: arriva
      { station: "DLO2", nome: "Bianchi Luca", driverId: "B2", pacchi: 90 }, // mai stato nelle sue station: non arriva
    ];
    expect(pacchiPerOperations(righe, mie, new Set(["A1"]))).toEqual([righe[0], righe[1]]);
    // le station figlie stanno con la madre: chi segue DVN1 vede DVN5 e DVN6 per intero
    expect(codiciOperations(["DVN1", "DLZ2"])).toEqual(["DVN1", "DLZ2", "DVN5", "DVN6", "DLZ3"]);
    expect(pacchiPerOperations([{ station: "DVN5", driverId: "Z9" }, { station: "DLZ3", driverId: "Z8" }], ["DVN1"], new Set())).toEqual([{ station: "DVN5", driverId: "Z9" }]);
  });
  it("un file non può dirsi di un'altra station: tipo, station e mesi li decide il sito, e un tracking è sempre un file", () => {
    const server = leggi("src/lib/presenze/condivisiServer.ts");
    expect(server).toMatch(/const meta = \{ \.\.\.resto, kind: t\.kind, station: t\.station/);
    expect(server).toMatch(/t\.kind !== "FLEX" && t\.formato !== "FILE"/);
    expect(leggi("src/lib/presenze/condivisi.ts")).toMatch(/\.\.\.meta, kind: f\.kind/);
    // un file sostituito non si cancella per sempre: restano i pezzi, e ricaricandolo torna in vigore
    expect(server).not.toMatch(/presenzeFileParte\.deleteMany\(\{ where: \{ hash: \{ in: hs \} \} \}\)/);
    expect(server).toMatch(/c\.eliminatoDa !== SOSTITUITO/);
  });
  it("un tracking prende il posto di un altro solo se copre gli stessi mesi", () => {
    expect(stessoPeriodo(["2026-12"], ["2026-12"])).toBe(true);
    expect(stessoPeriodo(["2026-11", "2026-12"], ["2026-12", "2026-11"])).toBe(true);
    expect(stessoPeriodo(["2026-12"], ["2026-11", "2026-12"])).toBe(false);
  });
});

describe("ruolo Operations: i blocchi stanno sul server", () => {
  it("ogni porta delle presenze passa dall'accesso per station", () => {
    const porte: [string, RegExp][] = [
      ["src/lib/presenze/condivisiServer.ts", /accessoLettura\(user\)[\s\S]*accessoScrittura\(user\)/],
      ["src/app/api/presenze/condivisi/[hash]/[n]/route.ts", /accessoLettura\(user\)/],
      ["src/app/api/presenze/csv-amazon/route.ts", /copre\(accesso, station\)/],
      ["src/app/(app)/presenze/portaleAmazon.ts", /pacchiPerOperations/],
      ["src/app/(app)/presenze/actions.ts", /trovateDiOperations/],
      ["src/app/(app)/presenze/mogAction.ts", /export async function mogPerVerifica[\s\S]*accessoLettura\(user\)[\s\S]*copre\(accesso, c\.station\)/],
      ["src/app/(app)/presenze/fine-mese/opsActions.ts", /accessoScrittura\(user\)[\s\S]*copre\(accesso, r\.station\)/],
    ];
    for (const [file, deve] of porte) expect(leggi(file), file).toMatch(deve);
    // le quattro azioni che un operations usa non hanno più il solo permesso dell'ufficio
    const azioni = leggi("src/app/(app)/presenze/actions.ts");
    for (const nome of ["registraFile", "richiesteDelMese", "sincronizzaRichieste", "aggiornaRichieste"]) {
      const corpo = azioni.slice(azioni.indexOf(`export async function ${nome}`)).split("\nexport ")[0];
      expect(corpo, nome).toMatch(/accesso(Lettura|Scrittura)\(user\)/);
    }
    // la pagina di fine mese di un operations è la sua: niente MOG, niente ore per le buste, niente esecuzioni salvate
    const ops = leggi("src/app/(app)/presenze/fine-mese/FineMeseOps.tsx");
    expect(ops).not.toMatch(/BloccoMog|BloccoAdecco|salvaOreTracking|salvaEsecuzione|MalattieMese/);
    expect(leggi("src/app/(app)/presenze/fine-mese/page.tsx")).toMatch(/user\.role === "OPERATIONS"[\s\S]*?<FineMeseOps[\s\S]*?configPresenze\(\), esecuzioni/);
    // togliere un file dal sito resta dell'ufficio
    expect(leggi("src/lib/presenze/condivisiServer.ts")).toMatch(/export async function togliCondiviso[\s\S]*?if \(!puoScrivere\(user\)\)/);
  });
  it("requireUser chiude le altre pagine agli operations e a chi deve cambiare la password", () => {
    const auth = leggi("src/lib/auth.ts");
    expect(auth).toMatch(/user\.role === "OPERATIONS" && !soloOperations\(percorso\)/);
    expect(auth).toMatch(/user\.deveCambiarePassword && percorso !== PAGINA_ACCOUNT/);
  });
  it("la password iniziale non è scritta da nessuna parte nel repo", () => {
    // quella vera la dà il titolare a voce o in chat: qui si controlla solo che gli script la leggano da fuori
    const script = leggi("scripts/crea-operations-neon.mts");
    expect(script).toMatch(/process\.env\.PASSWORD_INIZIALE/);
    expect(script).not.toMatch(/Password0/i);
  });
});

describe("giro guidato degli operations", () => {
  const passi = passiOperations({ nome: "Mario", stations: ["DER1", "DER2"] });
  it("comincia dal benvenuto, finisce con il riepilogo, e ogni tappa dice su che pagina sta", () => {
    expect(passi[0].tipo).toBe("benvenuto");
    expect(passi[passi.length - 1].tipo).toBe("fine");
    for (const p of passi.slice(1, -1)) { expect(p.bersaglio, p.id).toBeTruthy(); expect(p.pagina, p.id).toMatch(/^\/presenze\/(archivio|verifica|fine-mese)$/); }
    expect(passi[0].testo.join(" ")).toContain("DER1 e DER2");
  });
  it("copre quello che ha chiesto l'ufficio: caricare, errori, stato, pacchi di Amazon, CSV", () => {
    const tutto = passi.map((p) => `${p.titolo} ${p.testo.join(" ")}`).join(" ");
    for (const parola of ["Trascina", "errori", "Stato", "fino a che giorno", "CSV", "Rivedi il tour"]) expect(tutto, parola).toContain(parola);
    // titolare 22/12/2026: nel giro anche il controllo con Zucchetti e le scadenze con i promemoria
    for (const parola of ["Zucchetti", "terzo lunedì", "primo del mese dopo", "tre giorni prima", "campanella"]) expect(tutto, parola).toContain(parola);
  });
  it("i bersagli del giro esistono nelle pagine", () => {
    const pagine = ["src/app/(app)/presenze/archivio/ArchivioOps.tsx", "src/app/(app)/presenze/verifica/VerificaClient.tsx", "src/app/(app)/presenze/PresenzeTabs.tsx", "src/app/(app)/presenze/fine-mese/FineMeseOps.tsx"].map(leggi).join("\n");
    for (const p of passi) if (p.bersaglio) expect(pagine, p.bersaglio).toContain(`"${p.bersaglio}"`);
  });
});

// Titolare 22/12/2026: «devono poter fare anche il controllo di Zucchetti a fine mese, se tutto torna con i tracking».
describe("controllo con Zucchetti di un operations: la risposta station per station", () => {
  const riep = (station: string) => ({ station, lavoratoriTracking: 10, lavoratoriZucchetti: 10, abbinati: 10, soloTracking: 0, soloZucchetti: 0, giorniConDelta: 0, deltaOreTot: 0, oreTrackingTot: 1600, oreZucchettiTot: 1600 });
  const d = (station: string, matricola: string, data: string) => ({ station, matricola, lavoratore: "Rossi Mario", contratto: "", data, giorno: "lun", oreTracking: 8, oreLavoro: 8, oreAssenzeRetrib: 0, oreAssenzeNonRetrib: 0, oreZucchetti: 6, delta: 2, lettura: "ore diverse", vociTracking: "" });
  const e = {
    anno: 2026, mese: 12, riepilogo: [riep("DER1"), riep("DER2")],
    delta: [d("DER2", "7", "2026-12-01"), d("DER2", "7", "2026-12-02"), d("DER2", "9", "2026-12-02")],
    nonAbbinati: [{ station: "DER2", fonte: "TRACKING", matricola: "11", lavoratore: "Verdi Anna", cf: "", contratto: "", oreMese: 40, nota: "" }],
    matrici: {}, domSic: [], domStd: [], tabellaSeiPiuDom: {}, consecutivi: [], mancanti: [],
  } as unknown as EsitoFineMese;
  it("torna, non torna, manca un file: tre risposte diverse, mai un «torna» senza i due file", () => {
    const r = esitiPerStation(e, ["DER1", "DER2", "DLO2"], { tracking: ["DER1", "DER2", "DLO2"], zucchetti: ["DER1", "DER2"] });
    expect(r.map((x) => x.torna)).toEqual([true, false, null]);
    expect(fraseStation(r[0])).toMatch(/^Sì, torna tutto/);
    expect(fraseStation(r[1])).toBe("No: 3 giorni con ore diverse (2 persone) e 1 persona che c'è solo nel tracking.");
    expect(r[2].manca).toEqual(["l'export Zucchetti"]);
    expect(fraseStation(r[2])).toBe("Non ho potuto fare il confronto: manca l'export Zucchetti.");
    // la risposta per tutte insieme: mai un «sì» se per una station il confronto non c'è
    expect(fraseTutte(r, "dicembre 2026")).toEqual({ testo: "No: in una station ci sono differenze da sistemare, e per una station manca un file.", tono: "no" });
    expect(fraseTutte([r[0], r[2]], "dicembre 2026")).toEqual({ testo: "Dove ho potuto confrontare torna tutto, ma per una station manca un file: il controllo non è finito.", tono: "manca" });
    expect(fraseTutte([r[0]], "dicembre 2026")).toEqual({ testo: "Sì: per dicembre 2026 torna tutto.", tono: "ok" });
    expect(fraseTutte([r[2]], "dicembre 2026").tono).toBe("manca");
    // senza il tracking dei dipendenti il confronto non c'è, anche se di differenze non ne risultano
    expect(esitiPerStation({ ...e, riepilogo: [] }, ["DER1"], { tracking: [], zucchetti: ["DER1"] })[0].torna).toBeNull();
  });
  it("il mese proposto: negli ultimi giorni quello in corso, altrimenti quello appena finito", () => {
    expect(meseDaControllare("2026-12-29")).toBe("2026-12");
    expect(meseDaControllare("2027-01-01")).toBe("2026-12");
    expect(meseDaControllare("2027-01-18")).toBe("2026-12");
    expect(meseDaControllare("2027-01-25")).toBe("2027-01");
  });
});
