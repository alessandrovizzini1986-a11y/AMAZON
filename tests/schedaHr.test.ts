import { describe, expect, it } from "vitest";
import { eta, leggiLeogruppo, nomiColonne, versioneDaNome } from "@/domain/personale/schedaHr";

const H = ["Azienda", "Dipendente", "Codice Fiscale", "Cognome", "Nome", "Mansione", "Descrizione", "Fil/Dipendenza", "Descrizione", "% Part Time", "Email Personale", "Nascita: Data", "Disabile: %"];
const M = [H,
  ["003000", "0009991", "prvmra80a01h501x", "Prova", "Mario", "S1", "AUTISTA", "0001", "LUOGO INVENTATO SIC DER1", 50, "mario@esempio.invalid", new Date("1980-01-01T00:00:00Z"), 0],
  ["003000", "0009992", "PRVLSU90B02H501Y", "Prova", "Luisa", "S2", "DISPATCHER", "0002", "SEDE", null, null, "1990-02-02 00:00:00", null],
  [null, null, null, "senza codice", null, null, null, null, null, null, null, null, null],
];

describe("anagrafica HR completa", () => {
  it("nomi delle colonne senza doppioni", () => {
    expect(nomiColonne(H).slice(5, 9)).toEqual(["Mansione", "Mansione: descrizione", "Fil/Dipendenza", "Fil/Dipendenza: descrizione"]);
    expect(nomiColonne(["A", "A", null])).toEqual(["A", "A (2)", "Colonna 3"]);
  });
  it("tiene tutti i campi pieni, con date e station", () => {
    const l = leggiLeogruppo(M as never);
    expect(l.scartate).toBe(1);
    expect(l.schede).toHaveLength(2);
    expect(l.schede[0]).toMatchObject({ cf: "PRVMRA80A01H501X", matricola: "0009991", cognome: "Prova", station: "DER1" });
    expect(l.schede[0].dati).toMatchObject({ "Mansione: descrizione": "AUTISTA", "% Part Time": 50, "Email Personale": "mario@esempio.invalid", "Nascita: Data": "1980-01-01", "Disabile: %": 0 });
    expect(l.schede[1].station).toBe("");
    expect(l.schede[1].dati["Nascita: Data"]).toBe("1990-02-02");
    const seriale = leggiLeogruppo([H, ["003000", "1", "PRVXXX00A00H501Z", "Prova", "Seriale", "S1", "AUTISTA", "1", "X DER2", 100, null, 29221, 0]] as never).schede[0];
    expect(seriale.dati["Nascita: Data"]).toBe("1980-01-01");
    expect(seriale.dati["% Part Time"]).toBe(100);
    expect("Email Personale" in l.schede[1].dati).toBe(false);
  });
  it("versione dal nome ed età", () => {
    expect(versioneDaNome("abc-LeogruppoCompleto_112030_Prova.xlsx")).toBe("2030-11");
    expect(versioneDaNome("senza data.xlsx")).toBeNull();
    expect(eta("1980-06-15", "2030-06-14")).toBe(49);
    expect(eta("1980-06-15", "2030-06-15")).toBe(50);
    expect(eta(null, "2030-01-01")).toBeNull();
  });
  it("file sbagliato", () => { expect(() => leggiLeogruppo([["x"]])).toThrow(/Leogruppo/); });
});
