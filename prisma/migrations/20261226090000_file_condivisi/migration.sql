-- CreateTable
CREATE TABLE "FileCondiviso" (
    "hash" TEXT NOT NULL,
    "nome" TEXT NOT NULL,
    "tipo" TEXT NOT NULL,
    "dimensione" INTEGER NOT NULL,
    "sezione" TEXT NOT NULL,
    "pagina" TEXT NOT NULL,
    "riservato" BOOLEAN NOT NULL DEFAULT false,
    "size" INTEGER NOT NULL,
    "parti" INTEGER NOT NULL,
    "completo" BOOLEAN NOT NULL DEFAULT false,
    "caricatoDaId" TEXT NOT NULL,
    "caricatoDa" TEXT NOT NULL,
    "caricatoIl" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "scadeIl" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "FileCondiviso_pkey" PRIMARY KEY ("hash")
);

-- CreateTable
CREATE TABLE "FileCondivisoParte" (
    "hash" TEXT NOT NULL,
    "n" INTEGER NOT NULL,
    "dati" BYTEA NOT NULL,

    CONSTRAINT "FileCondivisoParte_pkey" PRIMARY KEY ("hash","n")
);

-- CreateIndex
CREATE INDEX "FileCondiviso_scadeIl_idx" ON "FileCondiviso"("scadeIl");

-- CreateIndex
CREATE INDEX "FileCondiviso_pagina_idx" ON "FileCondiviso"("pagina");

-- AddForeignKey
ALTER TABLE "FileCondivisoParte" ADD CONSTRAINT "FileCondivisoParte_hash_fkey" FOREIGN KEY ("hash") REFERENCES "FileCondiviso"("hash") ON DELETE CASCADE ON UPDATE CASCADE;

