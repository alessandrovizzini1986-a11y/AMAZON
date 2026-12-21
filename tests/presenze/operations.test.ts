import { describe, it, expect } from "vitest";
import fs from "node:fs";
import { can } from "@/lib/rbac";
import { bloccato, menuPer, paginaIniziale } from "@/components/navModel";
import { codiciOperations, fileDiOperations, pacchiPerOperations, soloOperations, stationsOperations, stessoPeriodo, trovateDiOperations } from "@/domain/presenze/operations";
import { passiOperations } from "@/content/tourOperations";
import { puoUsareAssistente } from "@/domain/assistente";

// Richiesta n. 10 del sito (21/12/2026): il ruolo Operations vede solo i tracking delle sue station. Dati inventati.
const leggi = (p: string) => fs.readFileSync(p, "utf8");
describe("ruolo Operations: cosa apre", () => {
  it("le due pagine dei tracking, i messaggi all'ufficio e il proprio account; il resto no", () => {
    for (const p of ["/presenze/archivio", "/presenze/verifica", "/segnala", "/account", "/api/presenze/condivisi/abc/0", "/api/presenze/csv-amazon", "/api/segnala/xyz"]) expect(soloOperations(p), p).toBe(true);
    for (const p of ["/", "/presenze", "/presenze/fine-mese", "/presenze/configurazione", "/presenze/settimanale", "/presenze/gls", "/cruscotto", "/users", "/richieste", "/api/richieste/x", "/api/cerca", "/presenze/archivio-vecchio", "/costi", "/api/portale-amazon/rotte-forecast"]) expect(soloOperations(p), p).toBe(false);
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
  it("menu: tre collegamenti diretti, e la pagina d'ingresso è l'archivio", () => {
    const m = menuPer("OPERATIONS");
    expect(m.map((g) => g.items.map((i) => i.href))).toEqual([["/presenze/archivio"], ["/presenze/verifica"], ["/segnala"]]);
    expect(paginaIniziale("OPERATIONS")).toBe("/presenze/archivio");
  });
  it("chi ha «Presenze» nascosta non riapre le due pagine: non sono voci di menu a sé", () => {
    expect(bloccato("/presenze/archivio", ["/presenze"])).toBe(true);
    expect(bloccato("/presenze/verifica", ["/presenze"])).toBe(true);
    expect(bloccato("/api/presenze/csv-amazon", ["/presenze"])).toBe(true);
  });
});

describe("ruolo Operations: solo le sue station", () => {
  const mie = ["DER1", "DER2"];
  it("le station della scheda: solo le nostre 7, senza doppioni", () => {
    expect(stationsOperations(["der2", "DER1", "DER1", "XXX9", " dlz2 "])).toEqual(["DER1", "DER2", "DLZ2"]);
    expect(stationsOperations(null)).toEqual([]);
  });
  it("file: solo i tracking delle sue station (niente CSV Amazon, niente Zucchetti, niente altre station)", () => {
    expect(fileDiOperations({ kind: "TRACKING", station: "DER1" }, mie)).toBe(true);
    expect(fileDiOperations({ kind: "TRACKING", station: "DLO2" }, mie)).toBe(false);
    expect(fileDiOperations({ kind: "ZUCCHETTI", station: "DER1" }, mie)).toBe(false);
    expect(fileDiOperations({ kind: "FLEX", station: null }, mie)).toBe(false);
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
    ];
    for (const [file, deve] of porte) expect(leggi(file), file).toMatch(deve);
    // le quattro azioni che un operations usa non hanno più il solo permesso dell'ufficio
    const azioni = leggi("src/app/(app)/presenze/actions.ts");
    for (const nome of ["registraFile", "richiesteDelMese", "sincronizzaRichieste", "aggiornaRichieste"]) {
      const corpo = azioni.slice(azioni.indexOf(`export async function ${nome}`)).split("\nexport ")[0];
      expect(corpo, nome).toMatch(/accesso(Lettura|Scrittura)\(user\)/);
    }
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
    for (const p of passi.slice(1, -1)) { expect(p.bersaglio, p.id).toBeTruthy(); expect(p.pagina, p.id).toMatch(/^\/presenze\/(archivio|verifica)$/); }
    expect(passi[0].testo.join(" ")).toContain("DER1 e DER2");
  });
  it("copre quello che ha chiesto l'ufficio: caricare, errori, stato, pacchi di Amazon, CSV", () => {
    const tutto = passi.map((p) => `${p.titolo} ${p.testo.join(" ")}`).join(" ");
    for (const parola of ["Trascina", "errori", "Stato", "fino a che giorno", "CSV", "Rivedi il tour"]) expect(tutto, parola).toContain(parola);
  });
  it("i bersagli del giro esistono nelle pagine", () => {
    const pagine = ["src/app/(app)/presenze/archivio/ArchivioOps.tsx", "src/app/(app)/presenze/verifica/VerificaClient.tsx", "src/app/(app)/presenze/PresenzeTabs.tsx"].map(leggi).join("\n");
    for (const p of passi) if (p.bersaglio) expect(pagine, p.bersaglio).toContain(`"${p.bersaglio}"`);
  });
});
