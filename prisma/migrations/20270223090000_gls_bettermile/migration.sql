-- Bettermile, il portale dei giri di GLS: i numeri provvisori di oggi (per il widget) e le fermate dei giorni passati (per la mappa delle zone).
CREATE TABLE "GlsBmLive" ("giorno" TEXT NOT NULL, "lettoIl" TIMESTAMP(3) NOT NULL, "giri" JSONB NOT NULL, CONSTRAINT "GlsBmLive_pkey" PRIMARY KEY ("giorno"));
CREATE TABLE "GlsBmGiorno" ("giorno" TEXT NOT NULL, "attesi" INTEGER NOT NULL, "letti" INTEGER NOT NULL, "tentativi" INTEGER NOT NULL DEFAULT 1, "lettoIl" TIMESTAMP(3) NOT NULL, CONSTRAINT "GlsBmGiorno_pkey" PRIMARY KEY ("giorno"));
CREATE TABLE "GlsBmGiro" (
  "giorno" TEXT NOT NULL, "pda" INTEGER NOT NULL, "consegne" INTEGER NOT NULL, "consegnate" INTEGER NOT NULL, "nonConsegnate" INTEGER NOT NULL,
  "ritiri" INTEGER NOT NULL, "ritirati" INTEGER NOT NULL, "nonRitirati" INTEGER NOT NULL, "primo" INTEGER, "ultimo" INTEGER, "fermate" JSONB NOT NULL,
  "lettoIl" TIMESTAMP(3) NOT NULL, CONSTRAINT "GlsBmGiro_pkey" PRIMARY KEY ("giorno","pda")
);
