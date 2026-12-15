import { describe, expect, it } from "vitest";
import { daCercare, normalizza, paroleNome, pezzoTarga } from "@/domain/cerca";

describe("ricerca globale", () => {
  it("una targa si cerca senza spazi né trattini, in maiuscolo, solo se ha almeno una cifra", () => {
    expect(pezzoTarga("gd 076-dp")).toBe("GD076DP");
    expect(pezzoTarga("076")).toBe("076");
    expect(pezzoTarga("telepass")).toBeNull();
    expect(pezzoTarga("ab")).toBeNull();
  });
  it("le parole di un nome: senza accenti, almeno 2 lettere, al massimo 3", () => {
    expect(paroleNome("  Nicolò  ROSSI ")).toEqual(["nicolo", "rossi"]);
    expect(paroleNome("a b c")).toEqual([]);
    expect(paroleNome("uno due tre quattro")).toEqual(["uno", "due", "tre"]);
    expect(paroleNome("DER1")).toEqual([]);
    expect(paroleNome("ge 406")).toEqual([]);
  });
  it("si chiede al server da 2 caratteri", () => {
    expect(daCercare(" d ")).toBe(false);
    expect(daCercare("de")).toBe(true);
    expect(normalizza("Città  Più")).toBe("citta piu");
  });
});

import { pezzoNumero } from "@/domain/cerca";
describe("numeri SIM nella ricerca", () => {
  it("toglie spazi, trattini e prefisso", () => {
    expect(pezzoNumero("333 12 34")).toBe("3331234");
    expect(pezzoNumero("+39 333-1234567")).toBe("3331234567");
    expect(pezzoNumero("0039 3331234567")).toBe("3331234567");
  });
  it("non è un numero: lettere o troppo corto", () => {
    expect(pezzoNumero("GD076DP")).toBeNull();
    expect(pezzoNumero("333")).toBeNull();
  });
});
