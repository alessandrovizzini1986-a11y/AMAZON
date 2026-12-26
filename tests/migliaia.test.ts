import { execSync } from "node:child_process";
import { describe, expect, it } from "vitest";

// In italiano il browser scrive «1786» ma «17.860»: nella stessa colonna sembrano due modi diversi. Qui il punto c'è sempre.
describe("i numeri hanno sempre il punto delle migliaia", () => {
  it("ogni numero scritto in italiano chiede il punto", () => {
    const righe = execSync(`grep -rnoE '(toLocaleString|NumberFormat)\\("it-IT"(, \\{[^{}]*\\})?\\)' src --include=*.ts --include=*.tsx`, { encoding: "utf8" }).split("\n").filter(Boolean);
    expect(righe.length).toBeGreaterThan(300);
    const senza = righe.filter((r) => !/useGrouping: "always"|timeZone|dateStyle|month:/.test(r));
    expect(senza).toEqual([]);
  });
});
