-- Portali fornitori: numero da chiamare dal sito e tasti da premere dopo la risposta (opzione, PIN)
ALTER TABLE "PortaleCredenziale" ADD COLUMN "telefono" TEXT;
ALTER TABLE "PortaleCredenziale" ADD COLUMN "telefonoToni" TEXT;
