-- CreateTable
CREATE TABLE "ArcadePunteggio" (
    "id" TEXT NOT NULL,
    "stagione" INTEGER NOT NULL,
    "sigla" TEXT NOT NULL,
    "punti" INTEGER NOT NULL,
    "pacchi" INTEGER NOT NULL,
    "consegne" INTEGER NOT NULL,
    "multe" INTEGER NOT NULL,
    "voto" TEXT NOT NULL,
    "gettone" TEXT NOT NULL,
    "creatoIl" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ArcadePunteggio_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ArcadePunteggio_gettone_key" ON "ArcadePunteggio"("gettone");

-- CreateIndex
CREATE INDEX "ArcadePunteggio_stagione_punti_idx" ON "ArcadePunteggio"("stagione", "punti");

