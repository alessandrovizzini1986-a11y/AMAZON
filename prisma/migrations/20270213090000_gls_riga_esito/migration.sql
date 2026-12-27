-- Controllo di ogni mattina di GLS: quando una riga aperta è riuscita davvero, e quando la giacenza è comparsa nella stampa
ALTER TABLE "GlsRigaAperta" ADD COLUMN IF NOT EXISTS "riuscitaIl" TEXT, ADD COLUMN IF NOT EXISTS "giacenzaIl" TEXT;
