-- Dove ci sono state consegne di una zona di GLS, giorno per giorno, in esagoni di circa 260 metri: nasce dai giri di Bettermile. Niente palmari né persone.
CREATE TABLE "GlsZonaEsagono" ("data" TEXT NOT NULL, "zona" TEXT NOT NULL, "q" INTEGER NOT NULL, "r" INTEGER NOT NULL, "fermate" INTEGER NOT NULL, CONSTRAINT "GlsZonaEsagono_pkey" PRIMARY KEY ("data", "zona", "q", "r"));
