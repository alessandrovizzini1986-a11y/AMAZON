import { describe, expect, it, vi } from "vitest";
vi.mock("@/lib/auth", () => ({ requireUser: async () => null }));
vi.mock("@/app/(app)/fatture-amazon/Tabs", () => ({ Tabs: () => null }));
import { ROTTA_GLS, pulsantiGls, schedeGls } from "@/app/(app)/schedeGls";
import { SOLO_SUPER } from "@/components/navModel";

const PULSANTI = [{ href: "/costi/gls/mandati", nome: "Mandati" }, { href: ROTTA_GLS, nome: "Rotta" }, { href: "/costo-pacco", nome: "Costo per pacco di Amazon" }];
const nomi = (u: Parameters<typeof pulsantiGls>[0]) => pulsantiGls(u, PULSANTI).map((p) => p.nome);

describe("pulsanti delle pagine di GLS", () => {
  it("chi ha la riga di schede non si ritrova gli stessi collegamenti sotto il titolo", () => {
    const titolare = { role: "ADMIN" as const, nascosti: [] };
    expect(schedeGls(titolare).map((s) => s.href)).toEqual(["/gls/cruscotto", "/gls/controllo", "/gls/mattina", "/gls/giornata", "/gls/zone", "/gls/file", "/costi/gls/mandati", "/gls/pacco", "/costi/gls", "/gls/tariffa", "/presenze/gls", ROTTA_GLS]);
    // nella riga i nomi corti: il «GLS» lo dice già il gruppo
    expect(schedeGls(titolare).map((s) => s.label)).toEqual(["Cruscotto", "Com'è andata", "Ogni mattina", "Giornata tipo", "Zone", "Carica i file", "Penali e mandati", "Costo di un pacco", "Costo del personale", "Tariffa", "Presenze", "Costo di una rotta"]);
    expect(nomi(titolare)).toEqual(["Costo per pacco di Amazon"]);
  });
  it("una pagina che nella riga non c'è tiene il suo pulsante, uno per uno", () => {
    expect(nomi({ role: "ADMIN", nascosti: [...SOLO_SUPER, "/conto-economico"] })).toEqual(["Rotta", "Costo per pacco di Amazon"]);
    // chi non ha la riga di schede (una pagina sola di GLS) li tiene tutti
    expect(nomi({ role: "DRIVER", nascosti: [] })).toEqual(["Mandati", "Rotta", "Costo per pacco di Amazon"]);
  });
});
