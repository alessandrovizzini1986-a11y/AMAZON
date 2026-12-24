import { describe, expect, it } from "vitest";
import { passiNovita } from "@/content/novita";
import { pagineCercabili, SOLO_SUPER } from "@/components/navModel";

const tutte = new Set(pagineCercabili("ADMIN").map((p) => p.href));
// chi fa il giro del portale dal 24/12/2026 apre anche «Carica un file»
const chiFaIlGiro = new Set(pagineCercabili("ADMIN", SOLO_SUPER.filter((h) => h !== "/caricamenti")).map((p) => p.href));
const id = (p: { id: string }[]) => p.map((x) => x.id);
const tappa = (p: ReturnType<typeof passiNovita>, i: string) => p.find((x) => x.id === i)!;

describe("giro delle novità", () => {
  it("il titolare: prima il menu nuovo, poi poche novità dei giorni scorsi", () => {
    const p = passiNovita({ nome: "Prova", superAdmin: true, pagine: tutte, solleciti: true });
    expect(id(p)).toEqual(["novita-benvenuto", "novita-menu", "novita-spostate", "novita-riunione", "novita-caricare", "novita-azienda", "novita-decisioni", "novita-controlli", "novita-giro", "novita-cerca", "novita-numeri", "novita-fine"]);
    expect(p[0].titolo).toBe("Ciao Prova, il menu è nuovo");
    expect(tappa(p, "novita-menu").bersaglio).toBe("menu");
    expect(tappa(p, "novita-menu").testo[1]).toBe("Alcuni nomi sono cambiati: «Conto economico» adesso è «Quanto ci resta», «Dati Amazon» adesso è «Rotte fatte», «Forecast» adesso è «Rotte previste».");
    expect(tappa(p, "novita-spostate").testo).toHaveLength(3);
    expect(tappa(p, "novita-spostate").testo[2]).toContain("Persone → Buste paga → Cedolini");
    expect(tappa(p, "novita-azienda").testo[0]).toContain("In Oggi → Tutta l'azienda ci sono");
    expect(tappa(p, "novita-controlli").testo[0]).toContain("In File e controlli → Cosa non torna c'è");
    expect(tappa(p, "novita-cerca").testo.join(" ")).toMatch(/numeri delle SIM.*persone/);
  });
  it("chi fa il giro del portale vede «Carica un file», ma niente riunione, ferie, cedolini e decisioni", () => {
    const p = passiNovita({ nome: "Prova", superAdmin: false, pagine: chiFaIlGiro, solleciti: true });
    expect(id(p)).toEqual(["novita-benvenuto", "novita-menu", "novita-spostate", "novita-caricare", "novita-giro", "novita-cerca", "novita-numeri", "novita-solleciti", "novita-fine"]);
    expect(tappa(p, "novita-spostate").testo).toEqual([expect.stringContaining("Bastano i furgoni?")]);
    expect(p.flatMap((x) => x.testo).join(" ")).not.toMatch(/Ferie|cedolini|Tutta l'azienda|archivio buste|registro di completezza/);
  });
  it("gli esempi di nome cambiato sono di pagine che la persona vede; senza, la frase non c'è", () => {
    const p = passiNovita({ nome: "Prova", superAdmin: false, pagine: new Set(["/presenze", "/archivio"]), solleciti: false });
    expect(id(p)).toEqual(["novita-benvenuto", "novita-menu", "novita-csv-mese", "novita-cerca", "novita-numeri", "novita-fine"]);
    expect(tappa(p, "novita-menu").testo[1]).toBe("Alcuni nomi sono cambiati: «Presenze» adesso è «Presenze Amazon», «Archivio file» adesso è «File già caricati».");
    expect(tappa(passiNovita({ nome: "Prova", superAdmin: false, pagine: new Set(), solleciti: false }), "novita-menu").testo).toHaveLength(2);
  });
  it("resta corto per tutti: al massimo 12 tappe e frasi brevi, senza nomi di prima e senza «In una schermata» nel menu", () => {
    const chi = [{ superAdmin: true, pagine: tutte }, { superAdmin: false, pagine: chiFaIlGiro }, { superAdmin: false, pagine: tutte }, { superAdmin: false, pagine: new Set(pagineCercabili("CONTROLLO", SOLO_SUPER).map((p) => p.href)) }];
    for (const c of chi) for (const solleciti of [true, false]) {
      const p = passiNovita({ nome: "Prova", ...c, solleciti });
      expect(p.length).toBeLessThanOrEqual(12);
      expect(new Set(id(p)).size).toBe(p.length);
      for (const x of p) { expect(x.titolo.length, x.id).toBeLessThan(45); expect(x.testo.length, x.id).toBeLessThanOrEqual(3); for (const t of x.testo) expect(t.length, `${x.id}: ${t}`).toBeLessThan(230); }
      const testo = p.filter((x) => x.id !== "novita-menu").flatMap((x) => [x.titolo, ...x.testo, x.quando ?? ""]).join(" ");
      expect(testo).not.toMatch(/Giri guidati|Dati Amazon|Conto economico|Caricamenti del mese|Archivio →|Panoramica|«In una schermata»|undefined/);
    }
  });
});
