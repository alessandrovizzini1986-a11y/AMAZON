import { describe, it, expect } from "vitest";
import { nomeAzione } from "@/domain/azioni";

describe("nome delle operazioni del registro", () => {
  it("traduce sezione e operazione, lascia com'è quello che non conosce", () => {
    expect(nomeAzione("config.update")).toBe("Configurazione: modifica");
    expect(nomeAzione("costi.festivo.elimina")).toBe("Costo del personale: festivi, eliminazione");
    expect(nomeAzione("costi.sconosciuta")).toBe("Costo del personale: sconosciuta");
    expect(nomeAzione("prova.qualcosa")).toBe("prova.qualcosa");
  });
});
