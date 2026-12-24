import { describe, expect, it } from "vitest";
import { GRUPPI, PAGINE_INTERNE, cercaPagine, pagineCercabili } from "@/components/navModel";
import { PAROLE_RICERCA } from "@/components/paroleRicerca";

const pagine = pagineCercabili("ADMIN");
const primi = (q: string, n = 4) => cercaPagine(q, pagine).slice(0, n).map((p) => p.href);

describe("la ricerca capisce le parole di chi cerca", () => {
  // le parole con cui nello studio del 24/12/2026 non si trovava la pagina
  it.each([
    ["busta paga", "/personale-buste/archivio"], ["gasolio", "/fatture-amazon/carburante"], ["somministrati", "/personale-fabbisogno"], ["restituire", "/vehicles/riconsegne"],
    ["noleggio", "/vehicles"], ["giacche", "/divise-dpi"], ["istruzioni", "/vademecum"], ["telefono", "/telefoni"], ["accesso", "/users"], ["query std", "/costi/consuntivo"],
    ["ferie", "/costi/ferie"], ["chi è in malattia oggi", "/personale-assenze/certificati"], ["contratti in scadenza", "/personale-fabbisogno"], ["furgoni che bastano", "/riunione"],
    ["dov'è il furgone", "/telematica/mappa"], ["quanto abbiamo guadagnato", "/conto-economico"], ["penali gls", "/costi/gls/mandati"], ["fatture", "/fatture-amazon"], ["fattura", "/fatture-amazon"],
    ["documenti amazon", "/compliance"], ["cedolino", "/personale-buste/archivio"], ["autista fermo", "/telematica/soste"], ["tracking", "/presenze/archivio"], ["incentivo", "/incentivi-peak"],
  ])("«%s» porta a %s tra i primi", (q, href) => { expect(primi(q, 5), primi(q, 8).join(" ")).toContain(href); });
  it("se nessuna pagina ha tutte le parole, mostra quelle che ne hanno almeno la metà; con parole senza senso niente", () => {
    expect(primi("cedolino zzzz")).toContain("/personale-buste/archivio");
    expect(cercaPagine("zzzz", pagine)).toEqual([]);
    expect(cercaPagine("   ", pagine)).toEqual([]);
  });
  it("ogni pagina con le sue parole esiste", () => {
    const ci = new Set([...GRUPPI.flatMap((g) => g.voci.map((v) => v.href)), ...PAGINE_INTERNE.map((p) => p.href)]);
    expect(Object.keys(PAROLE_RICERCA).filter((h) => !ci.has(h))).toEqual([]);
  });
});
