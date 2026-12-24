import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { RIGHE_IN_VISTA } from "@/components/TabellaCorta";

describe("TabellaCorta", () => {
  it("la regola di stile nasconde dalla riga dopo quelle in vista, solo a schermo", () => {
    const css = readFileSync("src/app/globals.css", "utf8");
    const blocco = css.slice(css.indexOf("/* TabellaCorta"));
    expect(blocco).toContain("@media screen");
    expect(blocco).toContain(`.tabella-corta tbody tr:nth-child(n + ${RIGHE_IN_VISTA + 1})`);
  });

  it("le tabelle accorciate così restano intere per TabelleMobile", () => {
    for (const f of ["personale-assenze/certificati/page.tsx", "presenze/configurazione/page.tsx", "costo-pacco/collegamento/page.tsx", "personale-malattia/MalattiaClient.tsx"]) {
      const pezzi = readFileSync(`src/app/(app)/${f}`, "utf8").split("<TabellaCorta").slice(1);
      expect(pezzi.length, f).toBeGreaterThan(0);
      for (const pezzo of pezzi) expect(pezzo.slice(0, pezzo.indexOf("</TabellaCorta>")), f).toContain("data-tabella-intera");
    }
  });

  it("dove si filtra, il numero di righe è quello delle righe filtrate", () => {
    expect(readFileSync("src/app/(app)/personale-malattia/MalattiaClient.tsx", "utf8")).toContain("<TabellaCorta righe={inTabella.length}>");
  });

  it("nessun modulo dentro un paragrafo: il browser lo sposta fuori e la pagina si ridisegna da capo", () => {
    const pagine = (d: string): string[] => readdirSync(d, { withFileTypes: true }).flatMap((x) => (x.isDirectory() ? pagine(`${d}/${x.name}`) : x.name.endsWith(".tsx") ? [`${d}/${x.name}`] : []));
    const sbagliate = pagine("src").filter((f) => readFileSync(f, "utf8").split(/<p[\s>]/).slice(1).some((p) => /<(form|table|ul|ol|section)[\s>]/.test(p.slice(0, Math.max(0, p.indexOf("</p>"))))));
    expect(sbagliate).toEqual([]);
  });
});
