-- Harmony: rotte e km pagati dallo ZIP settimanale del portale Amazon (titolare 16/12/2026)
-- CreateTable
CREATE TABLE "HarmonyRotta" (
    "data" TEXT NOT NULL,
    "stazione" TEXT NOT NULL,
    "percorso" TEXT NOT NULL,
    "tipoServizio" TEXT NOT NULL,
    "durataMin" INTEGER,
    "kmPianificati" DECIMAL(10,2) NOT NULL,
    "kmPagati" DECIMAL(10,2) NOT NULL,
    "pacchiConsegnati" INTEGER NOT NULL,
    "pacchiResi" INTEGER NOT NULL,
    "ritiri" INTEGER NOT NULL,
    "nDriver" INTEGER NOT NULL,
    "checkIn" TIMESTAMP(3),
    "checkOut" TIMESTAMP(3),
    "swa" BOOLEAN NOT NULL,
    "provvisoria" BOOLEAN NOT NULL,
    "daVerificare" BOOLEAN NOT NULL,
    "importId" TEXT NOT NULL,

    CONSTRAINT "HarmonyRotta_pkey" PRIMARY KEY ("data","stazione","percorso")
);

-- CreateTable
CREATE TABLE "HarmonyGiorno" (
    "data" TEXT NOT NULL,
    "stazione" TEXT NOT NULL,
    "rotte" INTEGER NOT NULL,
    "km" DECIMAL(12,2) NOT NULL,
    "rotteSwa" INTEGER NOT NULL,
    "kmSwa" DECIMAL(12,2) NOT NULL,
    "provvisorie" INTEGER NOT NULL,
    "daVerificare" INTEGER NOT NULL,
    "pacchi" INTEGER NOT NULL,
    "kmControllo" DECIMAL(12,2),
    "swaMancanti" TEXT NOT NULL DEFAULT '',
    "estrattoIl" TIMESTAMP(3) NOT NULL,
    "importId" TEXT NOT NULL,
    "rottePrima" INTEGER,
    "kmPrima" DECIMAL(12,2),
    "aggiornatoIl" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "HarmonyGiorno_pkey" PRIMARY KEY ("data","stazione")
);

-- CreateTable
CREATE TABLE "HarmonyImport" (
    "id" TEXT NOT NULL,
    "nomeFile" TEXT NOT NULL,
    "settimana" TEXT NOT NULL,
    "stazione" TEXT NOT NULL,
    "estrattoIl" TIMESTAMP(3) NOT NULL,
    "caricatoIl" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "caricatoDa" TEXT NOT NULL,
    "giorni" INTEGER NOT NULL,
    "saltati" INTEGER NOT NULL,
    "rotte" INTEGER NOT NULL,
    "km" DECIMAL(12,2) NOT NULL,
    "avvisi" JSONB NOT NULL,

    CONSTRAINT "HarmonyImport_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "HarmonyRotta_stazione_data_idx" ON "HarmonyRotta"("stazione", "data");

-- CreateIndex
CREATE INDEX "HarmonyImport_caricatoIl_idx" ON "HarmonyImport"("caricatoIl");

