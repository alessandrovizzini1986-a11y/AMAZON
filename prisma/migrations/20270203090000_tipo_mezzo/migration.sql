-- Tipo di mezzo (furgone, elettrico, cassonato, sponda, motrice) per il controllo giornaliero di GLS. Solo aggiunte.
ALTER TABLE "Vehicle" ADD COLUMN "tipoMezzo" TEXT;
ALTER TABLE "Vehicle" ADD COLUMN "tipoMezzoFonte" TEXT;
