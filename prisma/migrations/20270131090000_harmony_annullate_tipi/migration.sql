-- Rotte annullate in ritardo da Amazon divise per tipo di rotta (next, same, swa, altro). Solo un'aggiunta.
ALTER TABLE "HarmonyGiorno" ADD COLUMN "annullateTipi" JSONB;
