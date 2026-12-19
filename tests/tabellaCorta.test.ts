import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { RIGHE_IN_VISTA } from "@/components/TabellaCorta";

describe("TabellaCorta", () => {
  it("la regola di stile nasconde dalla riga dopo quelle in vista, solo a schermo", () => {
    const css = readFileSync("src/app/globals.css", "utf8");
    const blocco = css.slice(css.indexOf("/* TabellaCorta"));
    expect(blocco).toContain("@media screen");
    expect(blocco).toContain(`.tabella-corta tbody tr:nth-child(n + ${RIGHE_IN_VISTA + 1})`);
  });

  it("le tabelle accorciate così restano intere per TabelleMobile", () => {
    const pagina = readFileSync("src/app/(app)/personale-assenze/certificati/page.tsx", "utf8");
    for (const pezzo of pagina.split("<TabellaCorta").slice(1)) expect(pezzo.slice(0, pezzo.indexOf("</TabellaCorta>"))).toContain("data-tabella-intera");
  });
});
