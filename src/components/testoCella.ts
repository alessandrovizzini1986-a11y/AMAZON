/**
 * Il testo che si legge in una cella: senza la «i» delle spiegazioni, le frecce dell'ordinamento e le scritte che a questa larghezza
 * non si vedono. Dove un titolo ha due versioni, una per il telefono e una per il computer, sono tutte e due nella pagina: lette
 * insieme davano «Ritir.Ritirati» (26/12/2026). `via` = altre cose da non leggere.
 */
export function testoCella(el: Element, via = ""): string {
  const copia = el.cloneNode(true) as Element, vere = [...el.querySelectorAll("*")], copie = [...copia.querySelectorAll("*")];
  // la copia non ha uno stile suo: si guarda l'originale, e solo dove una classe parla di «hidden»
  vere.forEach((x, i) => { if (/hidden/.test(x.getAttribute("class") ?? "") && getComputedStyle(x).display === "none") copie[i].remove(); });
  copia.querySelectorAll(`[role="tooltip"], [role="button"], button > svg, .sr-only${via ? `, ${via}` : ""}`).forEach((x) => x.remove());
  return (copia.textContent ?? "").replace(/[↑↓▲▼⇅]/g, "").replace(/\s+/g, " ").trim();
}
