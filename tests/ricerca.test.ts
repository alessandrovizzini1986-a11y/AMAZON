import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { pagineCercabili, puntoDentro } from "@/components/navModel";
import { corretta, distanza, luoghiCercabili, siglaCercata, trova } from "@/components/ricerca";
import { SEZIONI_RICERCA } from "@/components/sezioniRicerca";
import { nomeDitta, pezzoFattura } from "@/domain/cerca";

const luoghi = luoghiCercabili(pagineCercabili("ADMIN"));
const primo = (q: string) => trova(q, luoghi).risultati[0]?.href;
const APP = join(process.cwd(), "src/app/(app)");
const file = (d: string): string[] => readdirSync(d).flatMap((n) => { const p = join(d, n); return statSync(p).isDirectory() ? file(p) : p.endsWith(".tsx") ? [p] : []; });

describe("la ricerca con le parole della gente", () => {
  // 26/12/2026: tre persone finte, senza conoscere il sito, hanno scritto cosa batterebbero per 78 bisogni veri (errori compresi)
  it("la pagina giusta è tra le prime tre almeno nove volte su dieci, e prima almeno tre su quattro", () => {
    const prove = JSON.parse(readFileSync("tests/ricercaPersone.json", "utf8")) as { giuste: string[]; cerca: string[] }[];
    let n = 0, prime = 0, tre = 0; const niente: string[] = [];
    for (const p of prove) for (const q of p.cerca) {
      const pag = [...new Set(trova(q, luoghi).risultati.map((x) => puntoDentro(x.href)))], i = pag.findIndex((h) => p.giuste.includes(h));
      n++; if (i === 0) prime++; if (i >= 0 && i < 3) tre++; if (!pag.length) niente.push(q);
    }
    expect(n).toBeGreaterThan(350);
    expect(tre / n).toBeGreaterThanOrEqual(0.9);
    expect(prime / n).toBeGreaterThanOrEqual(0.75);
    expect(niente).toEqual([]);
  });
  it.each([["malatia", "malattia"], ["gasoio", "gasolio"], ["pasword", "password"], ["riconsegna furgnoi", "riconsegna furgoni"]])("«%s» si corregge in «%s»", (q, giusta) => { expect(corretta(q, luoghi)).toBe(giusta); });
  it("una parola che esiste, corta o con le cifre non si corregge", () => {
    for (const q of ["gasolio", "rol", "der1", "GL123AB", "ferie"]) expect(corretta(q, luoghi), q).toBeNull();
  });
  it("lettera sbagliata, in più, in meno o scambiata", () => {
    expect([distanza("ferie", "ferie"), distanza("feria", "ferie"), distanza("ferrie", "ferie"), distanza("frie", "ferie"), distanza("freie", "ferie")]).toEqual([0, 1, 1, 1, 1]);
    expect(distanza("gasolio", "malattia")).toBeGreaterThan(2);
  });
  it("si arriva al punto della pagina, non solo alla pagina", () => {
    expect(primo("bollo")).toBe("/vehicles#scadenze");
    expect(primo("chi è malato oggi")).toBe("/personale-assenze/certificati#oggi");
    expect(primo("notifiche telefono")).toBe("/account#notifiche");
  });
  it("una sigla si spiega subito", () => {
    for (const q of ["MOG", "cos'è il mog", "cosa vuol dire mog", "cosa significa MOG?"]) expect(siglaCercata(q)?.sigla, q).toBe("MOG");
    expect(siglaCercata("furgoni")).toBeNull();
  });
  it("prudente: finché non si sa se è una persona, un nome non apre niente", () => {
    for (const q of ["rossi mario", "costa anna", "ferrari luca"]) expect(trova(q, luoghi, { prudente: true }).risultati, q).toEqual([]);
  });
  it("chi non apre una pagina non ne trova nemmeno i punti", () => {
    const pochi = luoghiCercabili(pagineCercabili("RESP_MEZZI")), ci = new Set(pagineCercabili("RESP_MEZZI").map((p) => p.href));
    for (const p of pochi.filter((x) => x.href.includes("#"))) expect(ci.has(puntoDentro(p.href)), p.href).toBe(true);
    expect(pochi.some((p) => p.href.startsWith("/personale-buste"))).toBe(false);
  });
  it("ogni punto esiste davvero: la pagina, l'ancora, il capitolo", () => {
    for (const s of SEZIONI_RICERCA) {
      const [pagina, ancora] = s.href.split("#");
      if (pagina.startsWith("/vademecum/")) { expect(existsSync(`content${pagina}.md`), s.href).toBe(true); continue; }
      expect(existsSync(join(APP, pagina, "page.tsx")), s.href).toBe(true);
      const dove = s.href.startsWith("/costi/parametri") ? file(join(APP, "costi")) : file(join(APP, pagina));
      if (ancora) expect(dove.some((f) => readFileSync(f, "utf8").includes(`id="${ancora}"`)), s.href).toBe(true);
    }
  });
});

describe("fatture e ditte", () => {
  it("riconosce il numero di una fattura", () => {
    for (const q of ["INV-IT3JDBF-0002702", "inv-it3jdbf-0002702", "0002702", "fattura 2702", "fatura numero 2702"]) expect(pezzoFattura(q), q).toBe("2702");
    for (const q of ["GL123AB", "der1", "fatture amazon", "fattura di novembre"]) expect(pezzoFattura(q), q).toBeNull();
  });
  it("trova il nome della ditta in mezzo alle altre parole", () => {
    expect(nomeDitta("password arval")).toBe("arval");
    expect(nomeDitta("quanto paghiamo Sebach")).toBe("sebach");
    expect(nomeDitta("quanto costa")).toBe("costa");
    expect(nomeDitta("busta paga")).toBeNull();
  });
});
