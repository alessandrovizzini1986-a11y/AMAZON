-- CreateTable
CREATE TABLE "BustaCostoPersona" (
    "meseBusta" TEXT NOT NULL,
    "station" TEXT NOT NULL,
    "gruppo" TEXT NOT NULL,
    "codice" TEXT NOT NULL,
    "nome" TEXT NOT NULL DEFAULT '',
    "categorie" JSONB NOT NULL,
    "tfr" DOUBLE PRECISION NOT NULL DEFAULT 0,

    CONSTRAINT "BustaCostoPersona_pkey" PRIMARY KEY ("meseBusta","station","gruppo","codice")
);

-- CreateIndex
CREATE INDEX "BustaCostoPersona_meseBusta_idx" ON "BustaCostoPersona"("meseBusta");

