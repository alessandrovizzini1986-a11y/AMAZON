-- CreateTable
CREATE TABLE "PortaleSyncPeriodo" (
    "fonte" TEXT NOT NULL,
    "stazione" TEXT NOT NULL,
    "periodo" TEXT NOT NULL,
    "esito" TEXT NOT NULL,
    "righe" INTEGER NOT NULL DEFAULT 0,
    "errore" TEXT,
    "giroId" TEXT NOT NULL,
    "tentativi" INTEGER NOT NULL DEFAULT 1,
    "aggiornatoIl" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PortaleSyncPeriodo_pkey" PRIMARY KEY ("fonte","stazione","periodo")
);

-- CreateTable
CREATE TABLE "PortaleDatoGrezzo" (
    "fonte" TEXT NOT NULL,
    "stazione" TEXT NOT NULL,
    "periodo" TEXT NOT NULL,
    "chiave" TEXT NOT NULL,
    "dati" JSONB NOT NULL,
    "primaVoltaIl" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "aggiornatoIl" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PortaleDatoGrezzo_pkey" PRIMARY KEY ("fonte","stazione","periodo","chiave")
);

-- CreateTable
CREATE TABLE "ScorecardStazione" (
    "stazione" TEXT NOT NULL,
    "settimana" TEXT NOT NULL,
    "punteggio" DECIMAL(6,2),
    "tier" TEXT,
    "rankStazione" INTEGER,
    "boc" TEXT,
    "cas" TEXT,
    "sicurezzaCompliance" DECIMAL(6,2),
    "qualita" DECIMAL(6,2),
    "metriche" JSONB NOT NULL,
    "soglie" JSONB NOT NULL,
    "file" TEXT,
    "aggiornatoIl" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ScorecardStazione_pkey" PRIMARY KEY ("stazione","settimana")
);

-- CreateTable
CREATE TABLE "RottaLive" (
    "data" TEXT NOT NULL,
    "stazione" TEXT NOT NULL,
    "routeCode" TEXT NOT NULL,
    "transporterId" TEXT NOT NULL DEFAULT '',
    "tipoServizio" TEXT NOT NULL DEFAULT '',
    "pacchiConsegnati" INTEGER NOT NULL,
    "pacchiRimanenti" INTEGER NOT NULL,
    "stopTotali" INTEGER NOT NULL,
    "stopCompletati" INTEGER NOT NULL,
    "aggiornatoIl" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RottaLive_pkey" PRIMARY KEY ("data","stazione","routeCode")
);

-- CreateIndex
CREATE INDEX "PortaleSyncPeriodo_esito_idx" ON "PortaleSyncPeriodo"("esito");

