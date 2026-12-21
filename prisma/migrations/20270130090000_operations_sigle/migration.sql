-- AlterEnum
ALTER TYPE "Role" ADD VALUE 'OPERATIONS';

-- AlterTable
ALTER TABLE "PresenzeGiustificativo" ADD COLUMN     "giustifica" BOOLEAN NOT NULL DEFAULT true;

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "deveCambiarePassword" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "stazioni" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- CreateTable
CREATE TABLE "PresenzeSigla" (
    "sigla" TEXT NOT NULL,
    "significato" TEXT NOT NULL,
    "giustifica" BOOLEAN NOT NULL,
    "esempi" JSONB NOT NULL,
    "stato" TEXT NOT NULL DEFAULT 'DA_APPROVARE',
    "propostaDaId" TEXT NOT NULL,
    "propostaDa" TEXT NOT NULL,
    "propostaIl" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "decisaDa" TEXT,
    "decisaIl" TIMESTAMP(3),
    "nota" TEXT,

    CONSTRAINT "PresenzeSigla_pkey" PRIMARY KEY ("sigla")
);

-- CreateIndex
CREATE INDEX "PresenzeSigla_stato_idx" ON "PresenzeSigla"("stato");

