import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { RIGHE_SOGLIA, RIGHE_VISIBILI, daAccorciare, eRigaTotale, etichettaComando } from "@/domain/tabelleCorte";

describe("tabelle lunghe: le prime righe e «mostra tutte»", () => {
  it("si accorcia solo oltre la soglia: una tabella di 12 mesi o di 17 righe resta intera", () => {
    expect(daAccorciare(12)).toBe(false);
    expect(daAccorciare(17)).toBe(false);
    expect(daAccorciare(RIGHE_SOGLIA)).toBe(false);
    expect(daAccorciare(RIGHE_SOGLIA + 1)).toBe(true);
    expect(RIGHE_VISIBILI).toBeLessThan(RIGHE_SOGLIA);
  });
  it("la riga dei totali in fondo al corpo si riconosce e resta in vista", () => {
    for (const t of ["Totale", "TOTALE Amazon", " Totali", "La più alta", "Il più basso", "In tutto"]) expect(eRigaTotale(t), t).toBe(true);
    for (const t of ["DER1", "Totalmente", "Mario Rossi", ""]) expect(eRigaTotale(t), t).toBe(false);
  });
  it("il pulsante dice quante righe ci sono", () => {
    expect(etichettaComando(12345, false)).toBe("Mostra tutte le 12.345 righe");
    expect(etichettaComando(45, false)).toBe("Mostra tutte le 45 righe");
    expect(etichettaComando(1234, true)).toBe(`Mostra solo le prime ${RIGHE_VISIBILI}`);
  });
});

/**
 * Il pulsante «Mostra tutte» è un elemento aggiunto a mano dentro la tabella. Messo prima che React abbia acceso quel
 * pezzo di pagina, React ridisegnava la pagina da capo (errore #418: 59 caricamenti su 60 con un telefono lento, misurato
 * il 19/12/2026 con scripts/misura-accensione.cjs). Si aggiunge solo dopo: lo dice `accesa` (src/components/accesa.ts).
 */
describe("tabelle lunghe: il pulsante si aggiunge solo quando la pagina è accesa", () => {
  const sorgenti = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? sorgenti(join(dir, f.name)) : /\.tsx?$/.test(f.name) ? [join(dir, f.name)] : []));
  it("in TabelleMobile il controllo viene prima di ogni modifica alla tabella", () => {
    const t = readFileSync("src/components/TabelleMobile.tsx", "utf8");
    const corpo = t.slice(t.indexOf("function accorcia("), t.indexOf("/** L'indirizzo per cui l'ancora"));
    const controllo = corpo.indexOf('if (!comando && !accesa(t)) return "aspetta";');
    expect(controllo).toBeGreaterThan(-1);
    // dopo il controllo: gli attributi che nascondono le righe e la <caption> con il pulsante
    for (const modifica of ['setAttribute("data-riga-totale"', 't.setAttribute("data-corta"', 'document.createElement("caption")', "t.appendChild("]) expect(corpo.indexOf(modifica), modifica).toBeGreaterThan(controllo);
    // una tabella che aspetta si riprova: l'accensione non cambia niente nella pagina, quindi nessuno avviserebbe
    expect(t).toContain('if (esito === "aspetta") aspetta = true;');
    expect(t).toMatch(/if \(aspetta\) riprova = setTimeout\(/);
  });
  it("in stampa la tabella è intera: la regola di stampa pesa quanto quella che nasconde le righe", () => {
    const css = readFileSync("src/app/globals.css", "utf8");
    const nascoste = "main table[data-corta]:not([data-aperta]) > tbody > tr:nth-child(n+11):not([data-riga-totale])";
    const nasconde = css.indexOf(`${nascoste} { display: none !important; }`);
    const stampa = css.indexOf(`${nascoste} { display: table-row !important; }`);
    expect(nasconde).toBeGreaterThan(-1);
    // dopo, e dentro @media print: a parità di peso vince l'ultima scritta
    expect(stampa).toBeGreaterThan(nasconde);
    expect(css.slice(nasconde, stampa)).toContain("@media print {");
  });
  it("nessuno nel sito ascolta l'evento usato per chiederlo a React", () => {
    // `accesa` manda un `gotpointercapture` finto alla tabella: chi lo ascoltasse lo riceverebbe a ogni tabella lunga
    for (const f of sorgenti("src")) {
      if (f.endsWith(join("components", "accesa.ts"))) continue;
      expect(/gotpointercapture/i.test(readFileSync(f, "utf8")), f).toBe(false);
    }
    const a = readFileSync("src/components/accesa.ts", "utf8");
    expect(a).toContain('const EVENTO = "gotpointercapture";');
    // deve risalire (bubbles): React lo ascolta sul documento
    expect(a).toContain("new PointerEvent(EVENTO, { bubbles: true, pointerId: PUNTATORE })");
  });
});
