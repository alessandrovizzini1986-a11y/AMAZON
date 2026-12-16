import { describe, expect, it } from "vitest";
import { gruppoGls } from "@/domain/consuntivo/completo";

describe("consuntivo GLS: voci", () => {
  it("pedaggi, ZTL e parcheggi tra gli automezzi vanno nelle loro voci", () => {
    expect(gruppoGls("MEZZI TRASPORTO", "AUTOMEZZI", "TELEPASS SPA")).toBe("PEDAGGI");
    expect(gruppoGls("MEZZI TRASPORTO", "AUTOMEZZI", "AUTOSTRADE PER L'ITALIA SPA")).toBe("PEDAGGI");
    expect(gruppoGls("MEZZI TRASPORTO", "AUTOMEZZI", "ZTL BOLOGNA")).toBe("PEDAGGI");
    expect(gruppoGls("MEZZI TRASPORTO", "AUTOMEZZI", "APCOA ITALIA SPA")).toBe("PARCHEGGI");
    expect(gruppoGls("MEZZI TRASPORTO", "AUTOMEZZI", "NOLEGGIATORE INVENTATO SRL")).toBe("FURGONI");
  });
  it("il resto come per Amazon: staff fuori, ricavi, personale", () => {
    expect(gruppoGls("COSTO LAVORO", "ACCANTONAMENTO SIC - STAFF")).toBe("STAFF");
    expect(gruppoGls("RICAVO", "")).toBe("RICAVI");
    expect(gruppoGls("COSTO LAVORO", "INTERNAL TEMPS")).toBe("PERSONALE_STD");
    expect(gruppoGls("SUPPORTO BUSINESS", "TELEFONICHE", "FORNITORE INVENTATO")).toBe("ALTRO");
  });
});
