import { describe, expect, it } from "vitest";
import { erroreLeggendo, erroreSalvando } from "@/lib/erroreClient";

const NON_SO = /non so se è stato salvato/;
const daNext = Object.assign(new Error("An error occurred in the Server Components render. The specific message is omitted in production builds"), { digest: "123" });

describe("cosa dire quando un salvataggio o una lettura non riesce", () => {
  it("senza risposta non si dice mai che non è stato salvato", () => {
    for (const e of [new TypeError("Failed to fetch"), new TypeError("Load failed"), new TypeError("NetworkError when attempting to fetch resource."), daNext, new Error("Cannot read properties of null (reading 'id')"), new Error("An unexpected response was received from the server."), new Error('[{"code":"too_small"}]'), new Error(""), new DOMException("The requested file could not be read", "NotReadableError"), null, undefined]) {
      expect(erroreSalvando(e), String(e)).toMatch(NON_SO);
      expect(erroreSalvando(e)).not.toMatch(/non (ho|è stato) salvato niente|rimasto quello/i);
      expect(erroreLeggendo(e)).toBe("Non riesco a leggere i dati adesso. Ricarica la pagina.");
    }
  });
  it("un messaggio nostro resta com'è, anche se non è un Error", () => {
    expect(erroreSalvando(new Error("Il mese non è ancora finito."))).toBe("Il mese non è ancora finito.");
    expect(erroreLeggendo("Questo file non sembra un mandato.")).toBe("Questo file non sembra un mandato.");
  });
  it("con la pagina rimasta alla versione vecchia si dice di ricaricare", () => {
    expect(erroreSalvando(new Error('Server Action "ab12" was not found on the server.'))).toMatch(/Il sito è stato aggiornato.*Ricaricala e riprova/);
  });
});
