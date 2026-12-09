-- CreateTable
CREATE TABLE "PortaleImport" (
    "id" TEXT NOT NULL,
    "creatoIl" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "caricatoDaId" TEXT NOT NULL,
    "nomeFile" TEXT NOT NULL,
    "hashFile" TEXT NOT NULL,
    "dspCodice" TEXT NOT NULL,
    "periodoDa" TEXT NOT NULL,
    "periodoA" TEXT NOT NULL,
    "versioneEstrattore" TEXT NOT NULL,
    "righeStazione" INTEGER NOT NULL,
    "righeDriver" INTEGER NOT NULL,
    "righeRotte" INTEGER NOT NULL,
    "nuove" INTEGER NOT NULL DEFAULT 0,
    "aggiornate" INTEGER NOT NULL DEFAULT 0,
    "invariate" INTEGER NOT NULL DEFAULT 0,
    "completato" BOOLEAN NOT NULL DEFAULT false,
    "avvisi" JSONB NOT NULL,

    CONSTRAINT "PortaleImport_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "VolumeStazioneGiorno" (
    "data" TEXT NOT NULL,
    "stazione" TEXT NOT NULL,
    "spediti" INTEGER NOT NULL,
    "consegnati" INTEGER NOT NULL,
    "dnr" INTEGER NOT NULL,
    "rotteCompletate" INTEGER NOT NULL,
    "rotteNextDay" INTEGER NOT NULL,
    "rts" INTEGER NOT NULL,
    "tentativi" INTEGER NOT NULL,
    "rtsClienteAssente" INTEGER NOT NULL,
    "rtsAttivitaChiusa" INTEGER NOT NULL,
    "rtsAccesso" INTEGER NOT NULL,
    "rtsIndirizzo" INTEGER NOT NULL,
    "nonSulFurgone" INTEGER NOT NULL,
    "rifiutati" INTEGER NOT NULL,
    "importId" TEXT NOT NULL,
    "aggiornatoIl" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "VolumeStazioneGiorno_pkey" PRIMARY KEY ("data","stazione")
);

-- CreateTable
CREATE TABLE "VolumeDriverGiorno" (
    "data" TEXT NOT NULL,
    "stazione" TEXT NOT NULL,
    "transporterId" TEXT NOT NULL,
    "spediti" INTEGER NOT NULL,
    "consegnati" INTEGER NOT NULL,
    "dnr" INTEGER NOT NULL,
    "rts" INTEGER NOT NULL,
    "rtsClienteAssente" INTEGER NOT NULL,
    "rtsAttivitaChiusa" INTEGER NOT NULL,
    "rifiutati" INTEGER NOT NULL,
    "podOpportunita" INTEGER NOT NULL,
    "podOk" INTEGER NOT NULL,
    "importId" TEXT NOT NULL,
    "aggiornatoIl" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "VolumeDriverGiorno_pkey" PRIMARY KEY ("data","stazione","transporterId")
);

-- CreateTable
CREATE TABLE "RottaGiorno" (
    "data" TEXT NOT NULL,
    "stazione" TEXT NOT NULL,
    "routeCode" TEXT NOT NULL,
    "tipoServizio" TEXT NOT NULL,
    "transporterId" TEXT,
    "nDriver" INTEGER NOT NULL,
    "stopTotali" INTEGER NOT NULL,
    "stopCompletati" INTEGER NOT NULL,
    "stopTentati" INTEGER NOT NULL,
    "stopAnnullati" INTEGER NOT NULL,
    "consegneTotali" INTEGER NOT NULL,
    "consegneCompletate" INTEGER NOT NULL,
    "consegneRiuscite" INTEGER NOT NULL,
    "pickupTotali" INTEGER NOT NULL,
    "pickupCompletati" INTEGER NOT NULL,
    "pacchiConsegnati" INTEGER NOT NULL,
    "pacchiResi" INTEGER NOT NULL,
    "pacchiRimanenti" INTEGER NOT NULL,
    "durataRotta" INTEGER NOT NULL,
    "durataBloccoMin" INTEGER NOT NULL,
    "partenzaPianificata" TEXT,
    "inizioItinerario" TEXT,
    "statoItinerario" TEXT NOT NULL,
    "importId" TEXT NOT NULL,
    "aggiornatoIl" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RottaGiorno_pkey" PRIMARY KEY ("data","stazione","routeCode")
);

-- CreateTable
CREATE TABLE "TransporterAmazon" (
    "transporterId" TEXT NOT NULL,
    "nomeAmazon" TEXT NOT NULL,
    "stazioni" TEXT NOT NULL DEFAULT '',
    "primoGiorno" TEXT NOT NULL DEFAULT '',
    "ultimoGiorno" TEXT NOT NULL DEFAULT '',
    "persona" TEXT,
    "nomePersona" TEXT,
    "metodo" TEXT,
    "collegatoDaId" TEXT,
    "aggiornatoIl" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TransporterAmazon_pkey" PRIMARY KEY ("transporterId")
);

-- CreateIndex
CREATE INDEX "PortaleImport_creatoIl_idx" ON "PortaleImport"("creatoIl");

-- CreateIndex
CREATE INDEX "VolumeStazioneGiorno_stazione_data_idx" ON "VolumeStazioneGiorno"("stazione", "data");

-- CreateIndex
CREATE INDEX "VolumeDriverGiorno_transporterId_data_idx" ON "VolumeDriverGiorno"("transporterId", "data");

-- CreateIndex
CREATE INDEX "RottaGiorno_transporterId_data_idx" ON "RottaGiorno"("transporterId", "data");

-- CreateIndex
CREATE INDEX "TransporterAmazon_persona_idx" ON "TransporterAmazon"("persona");

