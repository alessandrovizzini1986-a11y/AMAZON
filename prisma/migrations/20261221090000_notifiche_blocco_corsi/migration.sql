-- Avvisi a una persona: compaiono al suo prossimo accesso e restano finché non preme "Ho letto".
CREATE TABLE "NotificaUtente" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "titolo" TEXT NOT NULL,
    "testo" TEXT NOT NULL,
    "href" TEXT,
    "etichetta" TEXT,
    "creataDa" TEXT NOT NULL,
    "creataIl" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lettaIl" TIMESTAMP(3),

    CONSTRAINT "NotificaUtente_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "NotificaUtente_userId_lettaIl_idx" ON "NotificaUtente"("userId", "lettaIl");
-- Corsi tenuti chiusi a una persona finché il titolare non li apre.
CREATE TABLE "CorsoBlocco" (
    "userId" TEXT NOT NULL,
    "corso" TEXT NOT NULL,
    "creatoDa" TEXT NOT NULL,
    "creatoIl" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CorsoBlocco_pkey" PRIMARY KEY ("userId", "corso")
);
