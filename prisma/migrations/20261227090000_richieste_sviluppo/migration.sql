-- CreateTable
CREATE TABLE "RichiestaSviluppo" (
    "id" TEXT NOT NULL,
    "numero" SERIAL NOT NULL,
    "titolo" TEXT NOT NULL,
    "descrizione" TEXT NOT NULL,
    "pagina" TEXT,
    "stato" TEXT NOT NULL DEFAULT 'NUOVA',
    "risposta" TEXT,
    "pr" TEXT,
    "creatoDaId" TEXT NOT NULL,
    "creatoDa" TEXT NOT NULL,
    "creatoIl" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "aggiornatoIl" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RichiestaSviluppo_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RichiestaSviluppoAllegato" (
    "id" TEXT NOT NULL,
    "richiestaId" TEXT NOT NULL,
    "nome" TEXT NOT NULL,
    "tipo" TEXT NOT NULL,
    "dati" BYTEA NOT NULL,

    CONSTRAINT "RichiestaSviluppoAllegato_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "RichiestaSviluppo_stato_idx" ON "RichiestaSviluppo"("stato");

-- CreateIndex
CREATE INDEX "RichiestaSviluppoAllegato_richiestaId_idx" ON "RichiestaSviluppoAllegato"("richiestaId");

-- AddForeignKey
ALTER TABLE "RichiestaSviluppoAllegato" ADD CONSTRAINT "RichiestaSviluppoAllegato_richiestaId_fkey" FOREIGN KEY ("richiestaId") REFERENCES "RichiestaSviluppo"("id") ON DELETE CASCADE ON UPDATE CASCADE;

