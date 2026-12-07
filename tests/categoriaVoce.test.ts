import { describe, expect, it } from "vitest";
import { categoriaVoce } from "@/domain/personale/categoriaVoce";

describe("categoria delle voci di cedolino", () => {
  const c = (cod: string, d: string, comp?: number, tratt?: number) => categoriaVoce(cod, d, { competenza: comp, trattenuta: tratt });
  it("competenze", () => {
    expect(c("AA245", "Retribuzione", 1900)).toBe("RETRIBUZIONE");
    expect(c("T202", "Indennità di trasferta_art 11q", 200)).toBe("TRASFERTE");
    expect(c("S13000", "Straordinario 130%", 50)).toBe("STRAORDINARI");
    expect(c("AA518", "Lav. suppl. 118%", 300)).toBe("STRAORDINARI");
    expect(c("S05000", "Magg. Festiva 50%", 130)).toBe("MAGGIORAZIONI");
    expect(c("D1200", "Festivita' non goduta", 88)).toBe("FESTIVITA");
    expect(c("PX101", "Carenza malattia 100%", 88)).toBe("MALATTIA_AZIENDA");
    expect(c("PX110", "Integr.malattia", 40)).toBe("MALATTIA_AZIENDA");
    expect(c("PI110", "Malattia INPS 4-20", 130)).toBe("ANTICIPI_INPS");
    expect(c("007102", "TREDICESIMA", 900)).toBe("MENSILITA");
    expect(c("000510", "LIQUID. FERIE CESSATI", 700)).toBe("FERIE_LIQUIDATE");
    expect(c("TF200", "Anticipazione TFR", 1500)).toBe("FINE_RAPPORTO");
    expect(c("X1", "Voce sconosciuta", 10)).toBe("ALTRO");
  });
  it("trattenute", () => {
    expect(c("PXR100", "Assenza per malattia", undefined, 400)).toBe("ASSENZE_NON_PAGATE");
    expect(c("PXR120", "Ass. per maternità obblig", undefined, 400)).toBe("ASSENZE_NON_PAGATE");
    expect(c("TN518", "Infraz. codice stradale", undefined, 35)).toBe("T_MULTE");
    expect(c("PIMD20", "Multa disciplinare INPS", undefined, 11)).toBe("T_DANNI_DISCIPLINARI");
    expect(c("TN100", "Tratt.sindacale", undefined, 11)).toBe("T_SINDACALI");
    expect(c("TN600", "PIGNORAMENTO PRESSO TERZI", undefined, 188)).toBe("T_TERZI");
    expect(c("TN215", "Recupero Anticipo", undefined, 700)).toBe("T_ANTICIPI_ALTRE");
    expect(c("MOG14R", "14.ma liq.mensile recup", undefined, 90)).toBeNull();
  });
  it("fuori dal costo", () => {
    expect(c("L0100", "730O Irpef da rimb.", 324)).toBeNull();
    expect(c("TFR200", "Quota TFR")).toBeNull();
    expect(c("CN501", "Rest.Pignoramento presso terzi", 223)).toBeNull();
  });
});
