-- CreateTable
CREATE TABLE "AzioneAssistente" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "tipo" TEXT NOT NULL,
    "dati" JSONB NOT NULL,
    "riassunto" TEXT NOT NULL,
    "prima" TEXT NOT NULL,
    "dopo" TEXT NOT NULL,
    "stato" TEXT NOT NULL DEFAULT 'PROPOSTA',
    "esito" TEXT,
    "creataIl" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "decisaIl" TIMESTAMP(3),

    CONSTRAINT "AzioneAssistente_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "AzioneAssistente_userId_stato_idx" ON "AzioneAssistente"("userId", "stato");

