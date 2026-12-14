import { describe, expect, it } from "vitest";
import { gruppiToni, istruzioniToni, linkChiamata, numeroPulito } from "@/domain/portali/telefono";

describe("chiamata diretta dai Portali fornitori", () => {
  it("pulisce il numero e tiene il +", () => {
    expect(numeroPulito("800 426 426")).toBe("800426426");
    expect(numeroPulito("+39 06 1234567")).toBe("+39061234567");
  });
  it("numero verde con opzione e PIN: pause prima di ogni gruppo, # codificato", () => {
    expect(linkChiamata("800 123 456", "2 1234#")).toBe("tel:800123456,,,2,,,1234%23");
    expect(istruzioniToni("2 1234#")).toBe("poi premi 2, poi 1234#");
  });
  it("senza tasti è un link semplice; senza numero niente link", () => {
    expect(linkChiamata("051 123456", null)).toBe("tel:051123456");
    expect(linkChiamata("", "2")).toBeNull();
    expect(linkChiamata(null)).toBeNull();
  });
  it("tiene solo cifre, * e # nei tasti", () => {
    expect(gruppiToni("opz. 2, PIN 1234#")).toEqual(["2", "1234#"]);
  });
});
