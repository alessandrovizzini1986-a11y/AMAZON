-- App Android del giro del portale: file da scaricare e chiave della firma
CREATE TABLE "AppAndroid" (
    "id" TEXT NOT NULL,
    "versione" INTEGER NOT NULL DEFAULT 0,
    "nome" TEXT NOT NULL DEFAULT '',
    "dati" BYTEA NOT NULL,
    "sha256" TEXT NOT NULL DEFAULT '',
    "segreto" TEXT,
    "aggiornatoIl" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AppAndroid_pkey" PRIMARY KEY ("id")
);
