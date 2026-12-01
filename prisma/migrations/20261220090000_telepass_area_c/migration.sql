-- Ultimo scarico "Area C" dal portale Telepass: una riga per dispositivo, sostituite a ogni caricamento.
CREATE TABLE "TelepassAreaC" (
    "dispositivo" TEXT NOT NULL,
    "targa" TEXT NOT NULL,
    "attiva" BOOLEAN NOT NULL,
    "statoDispositivo" TEXT NOT NULL DEFAULT '',
    "centroCosto" TEXT NOT NULL DEFAULT '',
    "modello" TEXT NOT NULL DEFAULT '',
    "nomeFile" TEXT NOT NULL,
    "caricatoDa" TEXT NOT NULL,
    "caricatoIl" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TelepassAreaC_pkey" PRIMARY KEY ("dispositivo")
);
CREATE INDEX "TelepassAreaC_targa_idx" ON "TelepassAreaC"("targa");
