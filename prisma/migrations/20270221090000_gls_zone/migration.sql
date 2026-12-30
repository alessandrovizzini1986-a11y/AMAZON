ALTER TABLE "GlsRitiriZona" ADD COLUMN "localita" JSONB;
CREATE TABLE "GlsZonaScelta" (
  "codice" TEXT NOT NULL,
  "nome" TEXT,
  "titolare" TEXT,
  "da" TEXT NOT NULL,
  "il" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "GlsZonaScelta_pkey" PRIMARY KEY ("codice")
);
CREATE TABLE "GlsRuoloScelto" (
  "persona" TEXT NOT NULL,
  "jolly" BOOLEAN NOT NULL,
  "da" TEXT NOT NULL,
  "il" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "GlsRuoloScelto_pkey" PRIMARY KEY ("persona")
);
