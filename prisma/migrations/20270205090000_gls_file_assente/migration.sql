-- File GLS segnati «non c'è» per un giorno (solo aggiunte)
CREATE TABLE "GlsFileAssente" (
    "giorno" TEXT NOT NULL,
    "tipo" TEXT NOT NULL,
    "segnatoDa" TEXT,
    "segnatoIl" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "GlsFileAssente_pkey" PRIMARY KEY ("giorno","tipo")
);
