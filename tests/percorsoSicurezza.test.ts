import { describe, expect, it } from "vitest";
import { GIRO_SICURO as P } from "@/content/corsi/sicurezza";
import { SCENE } from "@/components/corsi/percorso/Scene";
import { DOMANDE_VERIFICA, RIPASSI, SOGLIA_VERIFICA, chiave, correggi, fermataPer, fraseGiro, giroFinito, pesca, ripassoDaAvvisare, statoFermate, vistaDomanda, type Figura, type Parti } from "@/domain/corsi/percorso";

const tutteLeParti = (): { dove: string; p: Parti }[] => P.fermate.flatMap((f) => [{ dove: f.slug, p: f as Parti }, ...(f.gls ? [{ dove: `${f.slug} (GLS)`, p: fermataPer(f, "gls") as Parti }] : [])]);
const barre = (slug: string, titolo: string) => { const f = P.fermate.find((x) => x.slug === slug)!.guarda.find((g): g is Extract<Figura, { tipo: "barre" }> => g.tipo === "barre" && g.titolo.includes(titolo)); return f!.barre; };
const somma = (b: { valore: number }[]) => b.reduce((a, x) => a + x.valore, 0);

describe("giro sicuro: le fermate", () => {
  it("quindici fermate con tutte le parti, slug diversi", () => {
    expect(P.fermate).toHaveLength(15);
    expect(new Set(P.fermate.map((f) => f.slug)).size).toBe(15);
    for (const { dove, p } of tutteLeParti()) {
      expect(p.apertura.length, dove).toBeGreaterThan(20);
      expect(p.portaVia.length, dove).toBeGreaterThan(20);
      expect(p.guarda.length, dove).toBeGreaterThan(0);
      expect(p.testo.length, dove).toBeGreaterThan(80);
      expect(p.testo.length, `${dove}: testo troppo lungo per una fermata`).toBeLessThan(1500);
      expect(p.indovina, `${dove}: ogni fermata comincia con «indovina»`).toBeTruthy();
    }
    for (const f of P.fermate) expect(f.slug.startsWith("_"), "le chiavi con «_» sono riservate a verifica, firme e ripassi").toBe(false);
  });
  it("indovina: il numero vero sta nella scala, il bivio ha la sua risposta", () => {
    for (const { dove, p } of tutteLeParti()) {
      const x = p.indovina!;
      if (x.tipo === "numero") { expect(x.vero, dove).toBeGreaterThanOrEqual(x.min); expect(x.vero, dove).toBeLessThanOrEqual(x.max); expect((x.vero - x.min) % x.passo, dove).toBe(0); }
      else expect(["a", "b"], dove).toContain(x.giusta);
    }
  });
  it("trova il pericolo: cinque punti dentro la scena, su un disegno che esiste", () => {
    const scene = new Set<string>();
    for (const { dove, p } of tutteLeParti()) {
      if (p.tocca?.tipo !== "scena") continue;
      scene.add(p.tocca.scena);
      expect(SCENE[p.tocca.scena], `${dove}: scena ${p.tocca.scena}`).toBeTruthy();
      expect(p.tocca.pericoli, dove).toHaveLength(5);
      expect(new Set(p.tocca.pericoli.map((x) => x.id)).size, dove).toBe(5);
      for (const x of p.tocca.pericoli) {
        expect(x.r, `${dove}/${x.id}: punto troppo piccolo per un dito`).toBeGreaterThanOrEqual(5);
        expect(x.x - x.r, `${dove}/${x.id}`).toBeGreaterThanOrEqual(0); expect(x.x + x.r, `${dove}/${x.id}`).toBeLessThanOrEqual(100);
        expect(x.y, `${dove}/${x.id}`).toBeGreaterThanOrEqual(5); expect(x.y, `${dove}/${x.id}`).toBeLessThanOrEqual(95);
      }
      // due punti non hanno lo stesso centro (400 × 240)
      const c = p.tocca.pericoli.map((x) => [x.x * 4, x.y * 2.4]);
      for (let i = 0; i < c.length; i++) for (let j = i + 1; j < c.length; j++) expect(Math.hypot(c[i][0] - c[j][0], c[i][1] - c[j][1]), `${dove}: punti ${i} e ${j} troppo vicini`).toBeGreaterThan(35);
    }
    expect([...scene].sort()).toEqual(Object.keys(SCENE).sort());
  });
  it("le storie hanno almeno una scelta sicura e una rischiosa", () => {
    for (const { dove, p } of tutteLeParti()) {
      if (p.tocca?.tipo !== "storia") continue;
      expect(p.tocca.scelte.some((s) => s.sicura), dove).toBe(true);
      expect(p.tocca.scelte.some((s) => !s.sicura), dove).toBe(true);
    }
  });
  it("la versione GLS cambia solo le parti scritte per GLS e non mostra i dati di Amazon", () => {
    const peak = P.fermate.find((f) => f.slug === "peak")!;
    expect(fermataPer(peak, "amazon")).toBe(peak);
    expect(fermataPer(peak, "gls").testo).not.toBe(peak.testo);
    expect(fermataPer(peak, "gls").titolo).toBe(peak.titolo);
    for (const f of P.fermate) expect(fermataPer(f, "gls").guarda.some((g) => g.tipo === "sito" && g.dato === "dvic"), f.slug).toBe(false);
  });
});

describe("giro sicuro: i numeri tornano con le slide di HSE", () => {
  it("cadute: 61 su 168 è il 36%, 1.600 su 2.875 è il 56%", () => {
    expect(Math.round((61 / 168) * 100)).toBe(36);
    expect(Math.round((1600 / 2875) * 100)).toBe(56);
  });
  it("nuovi lavoratori: le sette station fanno 487, i mesi fanno 1.308", () => {
    expect(somma(barre("peak", "nostre station"))).toBe(487);
    // i mesi letti dal grafico sommano 1.307, uno in meno del totale scritto da HSE: la fermata lo dice
    expect(somma(barre("peak", "mese per mese"))).toBe(1307);
    expect(JSON.stringify(P.fermate.find((f) => f.slug === "peak"))).toContain("uno in meno del totale scritto (1.308)");
    expect(207 + 219 + 233).toBe(659);
  });
  it("strada: 130 + 49 + 9 = 188 e per strada è il 31%", () => {
    expect(somma(barre("strada", "Dove sono successi"))).toBe(188);
    expect(Math.round(((49 + 9) / 188) * 100)).toBe(31);
  });
  it("ottobre e novembre: 28 infortuni; attestati scaduti: 13; malattie professionali: 9", () => {
    expect(somma(barre("mani", "ottobre e novembre"))).toBe(28);
    expect(somma(barre("carte-in-regola", "Attestati scaduti"))).toBe(13);
    expect(somma(barre("schiena", "malattia professionale"))).toBe(9);
  });
});

describe("giro sicuro: le carte", () => {
  it("sei Golden Rule, ognuna presa in una fermata sola", () => {
    expect(P.carte.map((k) => k.id)).toEqual(["evacuazione", "freddo", "bici", "trasferta", "chimico", "seveso"]);
    for (const k of P.carte) expect(P.fermate.filter((f) => f.carte?.includes(k.id)), k.id).toHaveLength(1);
    for (const f of P.fermate) for (const id of f.carte ?? []) expect(P.carte.some((k) => k.id === id), `${f.slug}: carta ${id}`).toBe(true);
  });
  it("ogni regola dice cosa fare o cosa non fare", () => {
    for (const k of P.carte) { expect(k.regole.length, k.id).toBeGreaterThanOrEqual(5); for (const r of k.regole) expect(r.si.length + r.no.length, `${k.id}/${r.titolo}`).toBeGreaterThan(0); }
    expect(P.carte.find((k) => k.id === "evacuazione")!.regole).toHaveLength(10);
    expect(P.carte.find((k) => k.id === "trasferta")!.regole).toHaveLength(10);
  });
});

describe("giro sicuro: niente dati di persone", () => {
  const tutto = JSON.stringify(P);
  it("nessun codice fiscale e nessun numero di pratica", () => {
    expect(tutto).not.toMatch(/[A-Z]{6}\d{2}[A-Z]\d{2}[A-Z]\d{3}[A-Z]/);
    expect(tutto).not.toMatch(/\d{9}/);
  });
  it("le malattie professionali sono solo un totale: niente diagnosi né siti", () => {
    const f = P.fermate.find((x) => x.slug === "schiena")!;
    expect(JSON.stringify(f)).not.toMatch(/tunnel|discopat|spondilo|dupuytren/i);
    expect(JSON.stringify(f)).not.toMatch(/DVN1|DLZ2|Vigonza|Pomezia/);
  });
});

describe("giro sicuro: verifica e ripassi", () => {
  it("la banca copre ogni fermata con almeno due domande, con risposte che esistono", () => {
    expect(new Set(P.domande.map((d) => d.id)).size).toBe(P.domande.length);
    for (const d of P.domande) { expect(P.fermate.some((f) => f.slug === d.fermata), d.id).toBe(true); expect(d.giusta, d.id).toBeGreaterThanOrEqual(0); expect(d.giusta, d.id).toBeLessThan(d.opzioni.length); expect(d.perche.length, d.id).toBeGreaterThan(20); }
    for (const f of P.fermate) expect(P.domande.filter((d) => d.fermata === f.slug).length, f.slug).toBeGreaterThanOrEqual(2);
    // la risposta giusta non sta sempre nello stesso posto
    for (const k of [0, 1, 2, 3]) expect(P.domande.filter((d) => d.giusta === k).length, `posto ${k}`).toBeGreaterThanOrEqual(5);
  });
  it("un tentativo: 12 domande diverse, su 12 fermate diverse, sempre le stesse con lo stesso seme", () => {
    const a = pesca(P.domande, "amazon", 7, DOMANDE_VERIFICA), b = pesca(P.domande, "amazon", 7, DOMANDE_VERIFICA), c = pesca(P.domande, "amazon", 8, DOMANDE_VERIFICA);
    expect(a).toHaveLength(12);
    expect(new Set(a.map((d) => d.id)).size).toBe(12);
    expect(new Set(a.map((d) => d.fermata)).size).toBe(12);
    expect(a.map((d) => d.id)).toEqual(b.map((d) => d.id));
    expect(a.map((d) => d.id)).not.toEqual(c.map((d) => d.id));
  });
  it("le domande di Amazon non escono nella versione GLS; al browser non arriva la soluzione", () => {
    for (let s = 0; s < 40; s++) expect(pesca(P.domande, "gls", s, DOMANDE_VERIFICA).some((d) => d.solo === "amazon")).toBe(false);
    expect(Object.keys(vistaDomanda(P.domande[0])).sort()).toEqual(["domanda", "id", "opzioni"]);
  });
  it("si passa con 10 su 12", () => {
    const d = pesca(P.domande, "amazon", 1, DOMANDE_VERIFICA);
    const con = (sbagliate: number) => correggi(d, Object.fromEntries(d.map((x, i) => [x.id, i < sbagliate ? (x.giusta + 1) % x.opzioni.length : x.giusta])), SOGLIA_VERIFICA);
    expect(con(2)).toMatchObject({ giuste: 10, superata: true });
    expect(con(3)).toMatchObject({ giuste: 9, superata: false });
    expect(correggi(d, {}, SOGLIA_VERIFICA)).toMatchObject({ giuste: 0, superata: false });
    expect(con(3).esiti.filter((e) => !e.ok).every((e) => P.fermate.some((f) => f.slug === e.fermata))).toBe(true);
  });
  it("il giro si fa in ordine e finisce con tutte le fermate", () => {
    const f = P.fermate.slice(0, 4);
    expect(statoFermate(f, new Set())).toEqual(["aperta", "chiusa", "chiusa", "chiusa"]);
    expect(statoFermate(f, new Set([f[0].slug, f[1].slug]))).toEqual(["fatta", "fatta", "aperta", "chiusa"]);
    expect(giroFinito(f, new Set(f.map((x) => x.slug)))).toBe(true);
    expect(giroFinito(f, new Set([f[0].slug]))).toBe(false);
    expect(fraseGiro(15, 15, true, 6, 6)).toContain("completo");
    expect(fraseGiro(15, 15, true, 4, 6)).toContain("2 firme");
  });
  it("i ripassi arrivano a 2, 7 e 30 giorni, una volta sola, senza raffiche", () => {
    const il = new Date("2026-12-18T10:00:00Z"), dopo = (g: number) => new Date(il.getTime() + g * 86_400_000);
    expect(RIPASSI).toEqual([2, 7, 30]);
    expect(ripassoDaAvvisare(il, dopo(1), new Set())).toBeNull();
    expect(ripassoDaAvvisare(il, dopo(2), new Set())).toBe(0);
    expect(ripassoDaAvvisare(il, dopo(3), new Set([0]))).toBeNull();
    expect(ripassoDaAvvisare(il, dopo(7.5), new Set([0]))).toBe(1);
    // nessuno ha fatto girare il promemoria per un mese: arriva solo l'ultimo
    expect(ripassoDaAvvisare(il, dopo(31), new Set())).toBe(2);
    expect(ripassoDaAvvisare(il, dopo(40), new Set([0, 1, 2]))).toBeNull();
    expect(chiave.ripasso("sicurezza", 1)).toBe("sicurezza/_ripasso-1");
  });
});
