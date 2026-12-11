-- CreateTable
CREATE TABLE "PortaleAgente" (
    "id" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "creatoIl" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "creatoDaId" TEXT,
    "revocatoIl" TIMESTAMP(3),
    "ultimoBattito" TIMESTAMP(3),
    "sessione" TEXT NOT NULL DEFAULT 'login_richiesto',
    "dettaglio" TEXT,
    "versione" TEXT,
    "giroInCorso" JSONB,
    "ultimoGiroOk" TIMESTAMP(3),

    CONSTRAINT "PortaleAgente_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PortaleComando" (
    "id" TEXT NOT NULL,
    "agenteId" TEXT NOT NULL,
    "tipo" TEXT NOT NULL,
    "creatoIl" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "creatoDaId" TEXT NOT NULL,
    "creatoDa" TEXT NOT NULL,
    "presoIl" TIMESTAMP(3),

    CONSTRAINT "PortaleComando_pkey" PRIMARY KEY ("id")
);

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
CREATE INDEX "PortaleComando_agenteId_presoIl_idx" ON "PortaleComando"("agenteId", "presoIl");

-- CreateIndex
CREATE INDEX "PortaleSyncPeriodo_esito_idx" ON "PortaleSyncPeriodo"("esito");

-- AddForeignKey
ALTER TABLE "PortaleComando" ADD CONSTRAINT "PortaleComando_agenteId_fkey" FOREIGN KEY ("agenteId") REFERENCES "PortaleAgente"("id") ON DELETE CASCADE ON UPDATE CASCADE;

