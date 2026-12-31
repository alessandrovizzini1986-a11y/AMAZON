-- Un appunto della tariffa GLS che il titolare mostra anche a chi apre la proposta («Conti a parte»). Gli altri restano suoi.
ALTER TABLE "TariffaNota" ADD COLUMN "condivisa" BOOLEAN NOT NULL DEFAULT false;
