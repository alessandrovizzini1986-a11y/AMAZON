-- Mandati GLS E3 (docs/gls/MANDATI_E3_formato.md) e furgone di ogni PDA giorno per giorno
-- CreateTable
CREATE TABLE "MandatoFile" (
    "id" TEXT NOT NULL,
    "nomeFile" TEXT NOT NULL,
    "sha256" TEXT NOT NULL,
    "stato" TEXT NOT NULL,
    "filiale" TEXT NOT NULL,
    "periodoDal" TEXT NOT NULL,
    "periodoAl" TEXT NOT NULL,
    "codifica" TEXT NOT NULL,
    "caricatoIl" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "caricatoDa" TEXT,
    "esito" TEXT NOT NULL,
    "dettaglio" TEXT NOT NULL,
    "magazzino" JSONB,

    CONSTRAINT "MandatoFile_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MandatoFileTesto" (
    "fileId" TEXT NOT NULL,
    "gzip" BYTEA NOT NULL,

    CONSTRAINT "MandatoFileTesto_pkey" PRIMARY KEY ("fileId")
);

-- CreateTable
CREATE TABLE "MandatoSocieta" (
    "fileId" TEXT NOT NULL,
    "societaCod" INTEGER NOT NULL,
    "societaNome" TEXT NOT NULL,
    "perConsegne" DECIMAL(12,2),
    "perRitiri" DECIMAL(12,2),
    "totaleSanzioni" DECIMAL(12,2),
    "totaleImponibile" DECIMAL(12,2),

    CONSTRAINT "MandatoSocieta_pkey" PRIMARY KEY ("fileId","societaCod")
);

-- CreateTable
CREATE TABLE "MandatoRiga" (
    "data" TEXT NOT NULL,
    "societa_cod" INTEGER NOT NULL,
    "pda" INTEGER NOT NULL,
    "descrizione" TEXT NOT NULL,
    "tipo_tariffa" TEXT NOT NULL,
    "gg" DECIMAL(4,1) NOT NULL,
    "imp_nolo" DECIMAL(12,2) NOT NULL,
    "imp_quota_presenza" DECIMAL(12,2) NOT NULL,
    "imp_special" DECIMAL(12,2) NOT NULL,
    "imp_altro" DECIMAL(12,2) NOT NULL,
    "cons_affid" INTEGER NOT NULL,
    "cons_fatte" INTEGER NOT NULL,
    "cons_non_fatte" INTEGER NOT NULL,
    "cons_shop" INTEGER NOT NULL,
    "cons_sds" INTEGER NOT NULL,
    "cons_kg_aff" DECIMAL(12,1) NOT NULL,
    "cons_kg_fatti" DECIMAL(12,1) NOT NULL,
    "cons_kg_non" DECIMAL(12,1) NOT NULL,
    "cons_kg_shop" DECIMAL(12,1) NOT NULL,
    "cons_kg_sds" DECIMAL(12,1) NOT NULL,
    "cons_col_aff" INTEGER NOT NULL,
    "cons_col_fatti" INTEGER NOT NULL,
    "cons_col_non" INTEGER NOT NULL,
    "cons_col_shop" INTEGER NOT NULL,
    "cons_col_sds" INTEGER NOT NULL,
    "cons_stop_tot" INTEGER NOT NULL,
    "cons_stop_shop" INTEGER NOT NULL,
    "cons_stop_sds" INTEGER NOT NULL,
    "imp_per_consegne" DECIMAL(12,2) NOT NULL,
    "rit_fatti" INTEGER NOT NULL,
    "rit_non_fatti" INTEGER NOT NULL,
    "rit_shop" INTEGER NOT NULL,
    "rit_sped_tot" INTEGER NOT NULL,
    "rit_sped_shop" INTEGER NOT NULL,
    "rit_kg_tot" DECIMAL(12,1) NOT NULL,
    "rit_kg_shop" DECIMAL(12,1) NOT NULL,
    "rit_col_tot" INTEGER NOT NULL,
    "rit_col_shop" INTEGER NOT NULL,
    "rit_stop_tot" INTEGER NOT NULL,
    "rit_stop_shop" INTEGER NOT NULL,
    "imp_per_ritiri" DECIMAL(12,2) NOT NULL,
    "imp_altro_variabile" DECIMAL(12,2) NOT NULL,
    "totale_servizi" INTEGER NOT NULL,
    "imp_totale" DECIMAL(12,2) NOT NULL,
    "imp_bonus_malus" DECIMAL(12,2) NOT NULL,
    "imp_immagine" DECIMAL(12,2) NOT NULL,
    "imp_fuel_surcharge" DECIMAL(12,2) NOT NULL,
    "fileId" TEXT NOT NULL,
    "riga_file" INTEGER NOT NULL,

    CONSTRAINT "MandatoRiga_pkey" PRIMARY KEY ("data","societa_cod","pda")
);

-- CreateTable
CREATE TABLE "MandatoBlocco" (
    "fileId" TEXT NOT NULL,
    "rigaFile" INTEGER NOT NULL,
    "societaCod" INTEGER NOT NULL,
    "pda" INTEGER NOT NULL,
    "descrizione" TEXT NOT NULL,
    "nRighe" INTEGER NOT NULL,
    "perConsegne" DECIMAL(12,2),
    "perRitiri" DECIMAL(12,2),
    "totale" JSONB NOT NULL,

    CONSTRAINT "MandatoBlocco_pkey" PRIMARY KEY ("fileId","rigaFile")
);

-- CreateTable
CREATE TABLE "MandatoSanzione" (
    "id" TEXT NOT NULL,
    "data" TEXT NOT NULL,
    "societaCod" INTEGER NOT NULL,
    "causale" TEXT NOT NULL,
    "quantita" INTEGER NOT NULL,
    "unitario" DECIMAL(12,2) NOT NULL,
    "totale" DECIMAL(12,2) NOT NULL,
    "note" TEXT NOT NULL,
    "fileId" TEXT NOT NULL,
    "rigaFile" INTEGER NOT NULL,

    CONSTRAINT "MandatoSanzione_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MandatoMagazzino" (
    "data" TEXT NOT NULL,
    "part_sped" INTEGER NOT NULL,
    "part_peso" DECIMAL(12,1) NOT NULL,
    "part_colli" INTEGER NOT NULL,
    "part_costo_sped" DECIMAL(12,3) NOT NULL,
    "part_costo_kg" DECIMAL(12,3) NOT NULL,
    "part_costo_collo" DECIMAL(12,3) NOT NULL,
    "part_lim_costo_sped" DECIMAL(12,3) NOT NULL,
    "part_lim_costo_kg" DECIMAL(12,3) NOT NULL,
    "part_lim_costo_collo" DECIMAL(12,3) NOT NULL,
    "part_sup_costo_sped" DECIMAL(12,3) NOT NULL,
    "part_sup_costo_kg" DECIMAL(12,3) NOT NULL,
    "part_sup_costo_collo" DECIMAL(12,3) NOT NULL,
    "part_importo" DECIMAL(12,2) NOT NULL,
    "arr_sped" INTEGER NOT NULL,
    "arr_peso" DECIMAL(12,1) NOT NULL,
    "arr_colli" INTEGER NOT NULL,
    "arr_costo_sped" DECIMAL(12,3) NOT NULL,
    "arr_costo_kg" DECIMAL(12,3) NOT NULL,
    "arr_costo_collo" DECIMAL(12,3) NOT NULL,
    "arr_lim_costo_sped" DECIMAL(12,3) NOT NULL,
    "arr_lim_costo_kg" DECIMAL(12,3) NOT NULL,
    "arr_lim_costo_collo" DECIMAL(12,3) NOT NULL,
    "arr_sup_costo_sped" DECIMAL(12,3) NOT NULL,
    "arr_sup_costo_kg" DECIMAL(12,3) NOT NULL,
    "arr_sup_costo_collo" DECIMAL(12,3) NOT NULL,
    "arr_importo" DECIMAL(12,2) NOT NULL,
    "quota_fissa" DECIMAL(12,2) NOT NULL,
    "importo_varie" DECIMAL(12,2) NOT NULL,
    "totale" DECIMAL(12,2) NOT NULL,
    "fileId" TEXT NOT NULL,
    "riga_file" INTEGER NOT NULL,

    CONSTRAINT "MandatoMagazzino_pkey" PRIMARY KEY ("data")
);

-- CreateTable
CREATE TABLE "GlsMezzoGiorno" (
    "giorno" TEXT NOT NULL,
    "pda" INTEGER NOT NULL,
    "targa" TEXT NOT NULL,
    "caricatoIl" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "GlsMezzoGiorno_pkey" PRIMARY KEY ("giorno","pda","targa")
);

-- CreateIndex
CREATE INDEX "MandatoFile_sha256_idx" ON "MandatoFile"("sha256");

-- CreateIndex
CREATE INDEX "MandatoFile_periodoDal_idx" ON "MandatoFile"("periodoDal");

-- CreateIndex
CREATE INDEX "MandatoRiga_fileId_idx" ON "MandatoRiga"("fileId");

-- CreateIndex
CREATE INDEX "MandatoSanzione_data_idx" ON "MandatoSanzione"("data");

-- CreateIndex
CREATE INDEX "MandatoSanzione_fileId_idx" ON "MandatoSanzione"("fileId");

-- CreateIndex
CREATE INDEX "MandatoMagazzino_fileId_idx" ON "MandatoMagazzino"("fileId");

