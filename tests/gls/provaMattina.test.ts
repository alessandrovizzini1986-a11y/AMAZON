import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type ExcelJS from "exceljs";
import { CASI, DATI_PROVA, FERME_DEL, GIORNI_PROVA, GIORNO_PROVA, INIZIO_PROVA, PALMARI_PROVA, PASSI_PROVA, motiviDi, pulito, situazioneProva } from "@/content/provaMattina";
import { CAUSE, GRUPPI_MATTINA, RESA_CONTRATTO, conDeposito, cosaManca, giornoScritto } from "@/domain/gls/mattina";
import { dovutoExpress12, entroIl } from "@/domain/gls/penali";
import { excelMattina } from "@/lib/gls/mattinaExcel";
import { datiExcelProva } from "@/lib/gls/mattinaExcelProva";
import { pct } from "@/app/(app)/gls/mattina/sintesi";

const somma = (xs: readonly number[]) => xs.reduce((a, x) => a + x, 0), testo = (id: string) => { const p = PASSI_PROVA.find((x) => x.id === id)!; return `${p.titolo} ${p.testo} ${p.sede ?? ""} ${p.fai ?? ""}`; };

describe("la giornata inventata", () => {
  it("i numeri tornano tra loro: palmari, motivi e pacchi di ogni giorno", () => {
    for (const g of GIORNI_PROVA) {
      const p = PALMARI_PROVA.filter((x) => x.data === g.data);
      expect([somma(p.map((x) => x.esiti)), somma(p.map((x) => x.consegnate))], g.data).toEqual([g.affidate, g.consegnate]);
      expect(somma(Object.values(motiviDi(g))), g.data).toBe(g.affidate - g.consegnate); expect(p.every((x) => x.consegnate <= x.esiti)).toBe(true);
    }
    expect(giornoScritto(GIORNO_PROVA)).toBe("martedì 12 gennaio"); expect(giornoScritto(FERME_DEL!)).toBe("giovedì 7 gennaio");
    expect(DATI_PROVA.palmari!.map((p) => p.pda)).toEqual([118]); expect(DATI_PROVA.voci.filter((v) => v.c.diverso).map((v) => v.nome)).toEqual(["Merce rimasta in deposito"]);
    const u = DATI_PROVA.penali!.ultimo!; expect([somma(u.per.map((x) => x.quante)), somma(u.per.map((x) => x.euro))]).toEqual([u.quante, u.euro]); expect(DATI_PROVA.penali!.entro).toBe(entroIl("2026-12"));
  });
  it("le frasi della guida dicono i numeri che si vedono in pagina", () => {
    const r = conDeposito([GIORNI_PROVA.at(-1)!])!; expect(pct(r.resa)).toBe("86,5%"); expect(r.totale).toBe(1040); expect(testo("resa")).toContain("86,5%"); expect(testo("resa")).toContain("1.040");
    const n = situazioneProva(true).aperte; expect(n).toEqual({ ritiri: 2, giacenze: 3, consegne: 6, ferme: 2, nap: 1 });
    for (const [id, parola] of [["ritiri", "Due"], ["giacenze", "Tre"], ["consegne", "Sei"], ["ferme", "Due"], ["nap", "Un"]] as const) expect(PASSI_PROVA.find((p) => p.id === id)!.titolo.startsWith(`${parola} `), id).toBe(true);
    // le spunte e le cause citate si chiamano così anche in pagina
    for (const g of GRUPPI_MATTINA) if (g.id !== "tempo") expect(testo(g.id)).toContain(`«${g.fatto}»`);
    for (const id of ["linea", "furgoni"]) expect(testo("causa")).toContain(`«${CAUSE.find((c) => c.id === id)!.nome}»`);
  });
  it("passo dopo passo si arriva alla fine, e prima non si chiude", () => {
    let x = INIZIO_PROVA; for (const p of PASSI_PROVA) { if (!p.fatto) continue; expect(p.fatto(x), p.id).toBe(false); if (p.id !== "chiudi") expect(cosaManca(situazioneProva(x.caricato), x.g).length, p.id).toBeGreaterThan(0); else expect(cosaManca(situazioneProva(x.caricato), x.g)).toEqual([]); x = p.perMe!(x); expect(p.fatto(x), p.id).toBe(true); }
    expect(x.g.chiusaIl).toBeTruthy();
    // qualunque causa uno abbia toccato prima, «Fallo tu per me» arriva in fondo
    for (const c of CAUSE) expect(PASSI_PROVA.at(-1)!.perMe!({ ...INIZIO_PROVA, g: { ...INIZIO_PROVA.g, cause: [c.id] } }).g.chiusaIl, c.id).toBeTruthy();
    // chi chiede subito di chiudere al posto suo si ritrova fatti anche gli altri passi
    const u = PASSI_PROVA.at(-1)!, y = u.perMe!(INIZIO_PROVA); expect(PASSI_PROVA.every((p) => !p.fatto || p.fatto(y))).toBe(true);
  });
  it("si controlla ieri: nessuna stampa dei giorni dopo può aver già risolto qualcosa", () => { expect([DATI_PROVA.recente, DATI_PROVA.risolte]).toEqual([true, 0]); });
  it("uno spazio in fondo a un testo non lascia la giornata «da salvare»: si toglie, come sul sito", () => { expect(pulito({ ticket: "INC1 ", tempo: 1, senzaTicket: false })).toEqual({ ticket: "INC1", tempo: 1, senzaTicket: false }); });
  it("ogni passo punta a un punto che nella pagina c'è", () => {
    const m = readFileSync("src/app/(app)/gls/mattina/Mattina.tsx", "utf8"), gruppi = new Set(GRUPPI_MATTINA.map((g) => `g-${g.id}`));
    for (const p of PASSI_PROVA) expect(gruppi.has(p.dove) ? m.includes("id={`g-${x.id}`}") : m.includes(`id="${p.dove}"`), p.dove).toBe(true);
  });
});

describe("i casi pratici", () => {
  const caso = (id: string) => CASI.find((c) => c.id === id)!, giusta = (id: string) => caso(id).opzioni[caso(id).giusta];
  it("sono dieci, ognuno con tre risposte diverse e almeno una regola citata", () => { expect(CASI).toHaveLength(10); expect(new Set(CASI.map((c) => c.id)).size).toBe(10); for (const c of CASI) { expect(new Set(c.opzioni).size).toBe(3); expect(c.regole.length).toBeGreaterThan(0); } expect(new Set(CASI.map((c) => c.giusta)).size).toBe(3); });
  it("i conti sono quelli del sito", () => {
    expect(giusta("express12")).toBe(`${dovutoExpress12({ fatto: true, ora: 728 })} €`); expect(giusta("ritiro")).toBe("125,82 €"); expect(giusta("motivo")).toBe(`${(6 * 2.58).toFixed(2).replace(".", ",")} €`);
    const r = conDeposito([{ affidate: 1000, consegnate: 960, deposito: 80 }])!; expect(r.resa).toBeLessThan(RESA_CONTRATTO); expect(giusta("resa")).toBe(`No: ${pct(r.resa)}`); expect(caso("resa").conto).toContain(pct(r.resa));
    expect(giusta("malus")).toBe(`${Math.round(100000 * (92 - 88) * 0.008).toLocaleString("it-IT", { useGrouping: "always" } as unknown as Intl.NumberFormatOptions)} €`);
    expect(giusta("contesta")).toContain(`${30 - dovutoExpress12({ fatto: true, ora: 728 })!} €`);
  });
  it("le frasi restano corte", () => { for (const t of [...PASSI_PROVA.map((p) => p.testo), ...CASI.flatMap((c) => [c.storia, c.perche, c.fai])]) for (const f of t.split(/(?<=[.?!:])\s+/)) expect(f.split(/\s+/).length, f).toBeLessThanOrEqual(20); });
});

it("l'Excel di prova: ogni conto torna, e si vede che è inventato", () => {
  const wb = excelMattina(datiExcelProva("2027-01-13T08:00:00Z")), p = wb.getWorksheet("Prova del nove")!, r = wb.getWorksheet("Riepilogo")!, v = (ws: ExcelJS.Worksheet, c: string) => (ws.getCell(c).formula ? ws.getCell(c).result : ws.getCell(c).value);
  for (let n = 4; n <= p.rowCount; n++) expect(v(p, `E${n}`), String(p.getCell(`A${n}`).value)).toBe("torna");
  expect(String(r.getCell("A1").value)).toContain("dati inventati"); expect(v(r, "B11")).toBe("Sì"); expect(v(r, "B12")).toBe("Sì");
});

it("la prova non scrive sul sito: tutte le azioni vere sono sostituite, e l'accesso è dell'ufficio", () => {
  const m = readFileSync("src/app/(app)/gls/mattina/Mattina.tsx", "utf8"), q = readFileSync("src/app/(app)/corsi/mattina-gls/Prova.tsx", "utf8");
  for (const a of m.match(/const VERE = \{ ([^}]+) \}/)![1].split(", ")) expect(q, a).toContain(`${a}: async`);
  expect(q).not.toContain('gls/mattina/actions"'); for (const f of ["src/app/(app)/corsi/mattina-gls/page.tsx", "src/app/api/corsi/mattina-gls/route.ts"]) expect(readFileSync(f, "utf8")).toContain('can(user, "costi.view")');
});
