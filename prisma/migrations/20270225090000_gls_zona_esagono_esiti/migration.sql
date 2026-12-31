-- Cosa succede in ogni esagono di una zona di GLS: consegne, quante a privati, quante con l'esito e quante tornate indietro. Solo somme.
ALTER TABLE "GlsZonaEsagono" ADD COLUMN "consegne" INTEGER, ADD COLUMN "privati" INTEGER, ADD COLUMN "esiti" INTEGER, ADD COLUMN "tornate" INTEGER;
