-- Divise e DPI: un form di inventario per riga (dall'export di Microsoft Forms) e gli ordini.
CREATE TABLE "DpiInventario" (
    "formId" INTEGER NOT NULL,
    "station" TEXT NOT NULL,
    "data" TEXT NOT NULL,
    "compilatoIl" TEXT NOT NULL,
    "compilatoDa" TEXT NOT NULL DEFAULT '',
    "quantita" JSONB NOT NULL,
    "nomeFile" TEXT NOT NULL,
    "caricatoDa" TEXT NOT NULL,
    "caricatoIl" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "DpiInventario_pkey" PRIMARY KEY ("formId")
);
CREATE INDEX "DpiInventario_station_data_idx" ON "DpiInventario"("station", "data");
CREATE TABLE "DpiOrdine" (
    "id" TEXT NOT NULL,
    "numero" TEXT NOT NULL DEFAULT '',
    "data" TEXT NOT NULL,
    "destinazione" TEXT NOT NULL,
    "fornitore" TEXT NOT NULL DEFAULT '',
    "stato" TEXT NOT NULL DEFAULT 'RICHIESTO',
    "arrivatoIl" TEXT,
    "note" TEXT NOT NULL DEFAULT '',
    "righe" JSONB NOT NULL,
    "creatoDa" TEXT NOT NULL,
    "creatoIl" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "DpiOrdine_pkey" PRIMARY KEY ("id")
);
