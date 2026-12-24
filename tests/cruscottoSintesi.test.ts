import { describe, expect, it } from "vitest";
import { senzaNottiGiaMostrate } from "@/app/(app)/cruscotto/sintesi";
import type { Novita } from "@/lib/novita";

// targhe inventate
const notte = (giorno: string, targa: string, tipo: Novita["tipo"] = "controllo"): Novita => ({ giorno, targa, tipo, testo: `Furgone ${targa} la notte a casa di qualcuno`, href: `/telematica/furgoni-casa?giorno=${giorno}` });
const forecast: Novita = { giorno: "2026-12-23", tipo: "file", testo: "Forecast caricato", href: "/fatture-amazon/forecast" };

describe("Cruscotto: «Cosa è cambiato» non ripete le notti del riquadro sopra", () => {
  const elenco = [notte("2026-12-23", "AA111AA"), notte("2026-12-23", "BB222BB", "file"), notte("2026-12-22", "AA111AA"), forecast];
  it("toglie solo la notte già scritta: stesso giorno e stessa targa", () => {
    expect(senzaNottiGiaMostrate(elenco, [{ giorno: "2026-12-23", targa: "AA111AA" }])).toEqual([elenco[1], elenco[2], forecast]);
  });
  it("se il riquadro non si è letto, o una riga in memoria non ha ancora la targa, non toglie niente", () => {
    expect(senzaNottiGiaMostrate(elenco, [])).toEqual(elenco);
    const { targa: _, ...senza } = elenco[0];
    expect(senzaNottiGiaMostrate([senza], [{ giorno: "2026-12-23", targa: "AA111AA" }])).toEqual([senza]);
  });
  it("se resta niente l'elenco è vuoto, e la sezione non si disegna", () => {
    expect(senzaNottiGiaMostrate([elenco[0]], [{ giorno: "2026-12-23", targa: "AA111AA" }])).toHaveLength(0);
  });
});
