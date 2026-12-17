-- Harmony: rotte annullate in ritardo da Amazon per station e giorno (voce «AMZL Late Cancel» in fattura)
ALTER TABLE "HarmonyGiorno" ADD COLUMN "annullateAmzl" INTEGER;
