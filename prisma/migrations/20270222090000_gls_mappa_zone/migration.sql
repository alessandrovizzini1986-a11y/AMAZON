CREATE TABLE "GlsVia" (
  "chiave" TEXT NOT NULL,
  "punti" JSONB NOT NULL,
  CONSTRAINT "GlsVia_pkey" PRIMARY KEY ("chiave")
);
CREATE TABLE "GlsZonaCella" (
  "data" TEXT NOT NULL,
  "zona" TEXT NOT NULL,
  "q" INTEGER NOT NULL,
  "r" INTEGER NOT NULL,
  "soste" INTEGER NOT NULL,
  CONSTRAINT "GlsZonaCella_pkey" PRIMARY KEY ("data", "zona", "q", "r")
);
