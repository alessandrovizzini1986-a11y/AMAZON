import { describe, expect, it } from "vitest";
import { unisciStime } from "@/domain/conto/economico";

describe("Conto economico: le voci stimate di tutte le station", () => {
  it("la stessa voce si dice una volta, con gli euro sommati", () => {
    expect(unisciStime(["incentivi Peak non ancora pagati (6.272 €)", "personale (stima)", "incentivi Peak non ancora pagati (15.376 €)", "personale (stima)"]))
      .toEqual(["incentivi Peak non ancora pagati (21.648 €)", "personale (stima)"]);
    expect(unisciStime([])).toEqual([]);
  });
});
