import { describe, expect, it } from "vitest";
import { vedeFile } from "@/domain/archivio/condivisi";
import { puoAprire } from "@/components/navModel";

// utenti inventati
const admin = { id: "u-admin", role: "ADMIN" as const, superAdmin: true, nascosti: [] };
const collega = { id: "u-collega", role: "ADMIN" as const, superAdmin: false, nascosti: ["/costi"] };
const altro = { id: "u-altro", role: "ADMIN" as const, superAdmin: false, nascosti: ["/carburante-telepass/q8"] };
const responsabile = { id: "u-resp", role: "RESP_MEZZI" as const, superAdmin: false, nascosti: [] };

describe("archivio condiviso: chi vede un file", () => {
  const q8 = { riservato: false, pagina: "/carburante-telepass/q8", caricatoDaId: "u-collega" };
  const busta = { riservato: true, pagina: "/costi/consuntivo", caricatoDaId: "u-admin" };
  it("un file normale lo vede chi può aprire la pagina da cui è stato caricato", () => {
    expect(vedeFile(collega, q8, [], puoAprire)).toBe(true);
    expect(vedeFile(altro, q8, [], puoAprire)).toBe(false); // voce di menu nascosta
  });
  it("chi non ha il permesso della pagina non lo vede", () => {
    expect(vedeFile(responsabile, { riservato: false, pagina: "/fatture-amazon/importa", caricatoDaId: "u-admin" }, [], puoAprire)).toBe(puoAprire(responsabile, "/fatture-amazon/importa"));
  });
  it("un file riservato lo vedono solo il super admin e gli utenti scelti", () => {
    expect(vedeFile(admin, busta, [], puoAprire)).toBe(true);
    expect(vedeFile(collega, busta, [], puoAprire)).toBe(false);
    expect(vedeFile(collega, busta, ["u-collega"], puoAprire)).toBe(true);
    expect(vedeFile(altro, busta, ["u-collega"], puoAprire)).toBe(false);
  });
  it("chi l'ha caricato lo vede sempre", () => {
    expect(vedeFile(collega, { ...busta, caricatoDaId: "u-collega" }, [], puoAprire)).toBe(true);
  });
});
