-- Notifiche sul telefono (notifiche web) e avviso serale dei furgoni a casa
ALTER TABLE "NotteFuoriBase" ADD COLUMN "avvisataIl" TIMESTAMP(3);
CREATE TABLE "PushIscrizione" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "endpoint" TEXT NOT NULL,
    "p256dh" TEXT NOT NULL,
    "auth" TEXT NOT NULL,
    "dove" TEXT NOT NULL DEFAULT '',
    "creataIl" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PushIscrizione_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "PushIscrizione_endpoint_key" ON "PushIscrizione"("endpoint");
CREATE INDEX "PushIscrizione_userId_idx" ON "PushIscrizione"("userId");
CREATE TABLE "PushChiave" (
    "id" TEXT NOT NULL,
    "pubblica" TEXT NOT NULL,
    "privata" TEXT NOT NULL,
    CONSTRAINT "PushChiave_pkey" PRIMARY KEY ("id")
);
-- le notti già avvisate fino a oggi non si riavvisano
UPDATE "NotteFuoriBase" SET "avvisataIl" = "creatoIl";
