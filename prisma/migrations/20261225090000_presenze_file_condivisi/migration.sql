-- CreateTable
CREATE TABLE "PresenzeFileCondiviso" (
    "hash" TEXT NOT NULL,
    "nome" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "station" TEXT,
    "tipo" TEXT,
    "mesi" TEXT[],
    "meta" JSONB NOT NULL,
    "formato" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "parti" INTEGER NOT NULL,
    "completo" BOOLEAN NOT NULL DEFAULT false,
    "caricatoDaId" TEXT NOT NULL,
    "caricatoDa" TEXT NOT NULL,
    "caricatoIl" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "scadeIl" TIMESTAMP(3) NOT NULL,
    "eliminatoIl" TIMESTAMP(3),
    "eliminatoDa" TEXT,

    CONSTRAINT "PresenzeFileCondiviso_pkey" PRIMARY KEY ("hash")
);

-- CreateTable
CREATE TABLE "PresenzeFileParte" (
    "hash" TEXT NOT NULL,
    "n" INTEGER NOT NULL,
    "dati" BYTEA NOT NULL,

    CONSTRAINT "PresenzeFileParte_pkey" PRIMARY KEY ("hash","n")
);

-- CreateIndex
CREATE INDEX "PresenzeFileCondiviso_scadeIl_idx" ON "PresenzeFileCondiviso"("scadeIl");

-- AddForeignKey
ALTER TABLE "PresenzeFileParte" ADD CONSTRAINT "PresenzeFileParte_hash_fkey" FOREIGN KEY ("hash") REFERENCES "PresenzeFileCondiviso"("hash") ON DELETE CASCADE ON UPDATE CASCADE;
