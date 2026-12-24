-- Perché una spedizione non è stata consegnata e un ritiro non è stato fatto: conteggi per motivo, mai nomi.
ALTER TABLE "GlsConsegneGiorno" ADD COLUMN "point" INTEGER, ADD COLUMN "motivi" JSONB;
ALTER TABLE "GlsRitiriZona" ADD COLUMN "motivi" JSONB;
