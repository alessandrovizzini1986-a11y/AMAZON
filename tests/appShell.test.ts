import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

/**
 * Il guscio delle pagine e il difetto di React in Next 15 (vedi src/components/Passa.tsx): un elemento del guscio che ha
 * come figli diretti pezzi mandati dal server in righe a parte fa fallire l'accensione della pagina («React error #418»).
 * Finché il sito è su Next 15, ogni elemento del guscio con più figli li tiene dentro <Passa>.
 */
describe("guscio delle pagine", () => {
  const t = readFileSync("src/components/AppShell.tsx", "utf8");
  // dopo l'apertura di questi elementi, il primo figlio è <Passa> (in mezzo può esserci solo un commento)
  const aperture = ['<div className="min-h-screen">', '<header className="sticky', '<div className="mx-auto flex h-14', 'items-center gap-1 xl:flex" aria-label="Menu principale">', 'md:flex xl:hidden" aria-label="Menu principale">', '<div data-tour="account"', '<nav data-tour="menu" className="fixed inset-x-0 bottom-0'];
  it("ogni elemento con più figli li tiene dentro <Passa>", () => {
    for (const a of aperture) {
      const i = t.indexOf(a);
      expect(i, a).toBeGreaterThan(-1);
      const dopo = t.slice(t.indexOf(">", i + a.length - 1) + 1).replace(/^\s*(\{\/\*[\s\S]*?\*\/\}\s*)*/, "");
      expect(dopo.startsWith("<Passa>"), a).toBe(true);
    }
  });
  it("aperture e chiusure di <Passa> tornano", () => {
    expect(t.match(/<Passa>/g)?.length).toBe(aperture.length);
    expect(t.match(/<\/Passa>/g)?.length).toBe(aperture.length);
  });
  it("Passa è un componente del browser che restituisce i figli e basta", () => {
    const p = readFileSync("src/components/Passa.tsx", "utf8");
    expect(p.startsWith('"use client";')).toBe(true);
    expect(p).toContain("return <>{children}</>;");
  });
});
