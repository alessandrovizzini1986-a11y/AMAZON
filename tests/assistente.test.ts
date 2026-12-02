import { describe, expect, it } from "vitest";
import { cercaBlocchi, parole, pezziRisposta, puoUsareAssistente } from "@/domain/assistente";

describe("assistente del sito", () => {
  it("toglie le parole vuote e gli accenti", () => {
    expect(parole("Come si fa la fine mese delle Presenze?")).toEqual(["fine", "mese", "presenze"]);
    expect(parole("Cos'è il 6° giorno")).toContain("giorno");
  });
  it("cerca nel vademecum: conta di più il titolo", () => {
    const blocchi = [
      { page: "Presenze", section: "Fine mese", text: "Confronta tracking e Zucchetti." },
      { page: "Multe", section: "Flusso", text: "La fine del mese si chiudono le multe." },
      { page: "Glossario", section: "DPI", text: "Dispositivi di protezione." },
    ];
    expect(cercaBlocchi("fine mese presenze", blocchi).map((b) => b.section)).toEqual(["Fine mese", "Flusso"]);
    expect(cercaBlocchi("il la di", blocchi)).toEqual([]);
  });
  it("nella risposta diventano link solo i percorsi interni", () => {
    expect(pezziRisposta("Vai su [Archivio](/presenze/archivio) e **trascina** i file")).toEqual([
      { tipo: "testo", testo: "Vai su " }, { tipo: "link", testo: "Archivio", href: "/presenze/archivio" },
      { tipo: "testo", testo: " e " }, { tipo: "grassetto", testo: "trascina" }, { tipo: "testo", testo: " i file" },
    ]);
    expect(pezziRisposta("[clicca](https://esempio.it)")).toEqual([{ tipo: "testo", testo: "[clicca](https://esempio.it)" }]);
    expect(pezziRisposta("[x](javascript:alert(1))")[0].tipo).toBe("testo");
  });
  it("non è per driver e Compliance", () => {
    expect(puoUsareAssistente("ADMIN")).toBe(true);
    expect(puoUsareAssistente("DRIVER")).toBe(false);
    expect(puoUsareAssistente("COMPLIANCE")).toBe(false);
  });
});

describe("assistente: tabelle e totali", async () => {
  const { tabella, totali, meseValido, intervalloMese } = await import("@/domain/assistente");
  const righe = [{ station: "DER1", nome: "Mario Rossi", ferie: 10.5 }, { station: "DER1", nome: "Anna Verdi", ferie: 2 }, { station: "DER2", nome: "Luca Bianchi", ferie: null }];
  it("tabella compatta con i trattini per i vuoti", () => {
    expect(tabella(righe)).toBe("station | nome | ferie\nDER1 | Mario Rossi | 10.50\nDER1 | Anna Verdi | 2\nDER2 | Luca Bianchi | —");
    expect(tabella(righe, 1)).toContain("altre 2 righe non mostrate");
    expect(tabella([])).toBe("Nessuna riga.");
  });
  it("i totali li fa il codice, per station e in tutto", () => {
    const t = totali(righe, ["ferie"], "station");
    expect(t).toContain("- DER1 (2 righe): ferie 12.50");
    expect(t).toContain("- DER2 (1 righe): ferie 0");
    expect(t).toContain("- TOTALE (3 righe): ferie 12.50");
  });
  it("mesi", () => {
    expect(meseValido("2026-11")).toBe("2026-11"); expect(meseValido("2026-13")).toBeNull(); expect(meseValido("novembre")).toBeNull();
    expect(intervalloMese("2026-12").lt.toISOString()).toBe("2027-01-01T00:00:00.000Z");
  });
});

describe("assistente: allegati", async () => {
  const { tipoAllegato, fogliInTesto } = await import("@/domain/assistente");
  it("riconosce i tipi", () => {
    expect(tipoAllegato("modulo.PDF", "")).toBe("pdf");
    expect(tipoAllegato("foto.jpg", "image/jpeg")).toBe("immagine");
    expect(tipoAllegato("Inventario.xlsx", "")).toBe("foglio");
    expect(tipoAllegato("dati.csv", "text/csv")).toBe("testo");
    expect(tipoAllegato("programma.exe", "application/octet-stream")).toBeNull();
    expect(tipoAllegato("vecchio.xls", "")).toBeNull();
  });
  it("foglio in testo, senza righe vuote, tagliato se lungo", () => {
    const t = fogliInTesto([{ name: "DPI", rows: [["Articolo", "Qta"], [null, null], ["Giacca; L", 3], [new Date("2026-12-01"), null]] }]);
    expect(t).toBe('### Foglio "DPI" (3 righe)\nArticolo;Qta\nGiacca  L;3\n2026-12-01');
    expect(fogliInTesto([{ name: "A", rows: Array.from({ length: 500 }, (_, i) => [`riga ${i}`, "x".repeat(50)]) }], 1000)).toContain("file tagliato");
  });
});
