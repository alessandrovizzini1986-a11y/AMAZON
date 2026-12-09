-- Mezzi di proprietà: bollo e assicurazione, e avvisi delle scadenze
ALTER TABLE "Vehicle" ADD COLUMN "proprieta" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Vehicle" ADD COLUMN "scadenzaBollo" TIMESTAMP(3);
ALTER TABLE "Vehicle" ADD COLUMN "scadenzaAssicurazione" TIMESTAMP(3);
CREATE TABLE "AvvisoScadenzaMezzo" (
    "id" TEXT NOT NULL,
    "vehicleId" TEXT NOT NULL,
    "tipo" TEXT NOT NULL,
    "scadenza" DATE NOT NULL,
    "soglia" INTEGER NOT NULL,
    "inviatoIl" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AvvisoScadenzaMezzo_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "AvvisoScadenzaMezzo_vehicleId_tipo_scadenza_soglia_key" ON "AvvisoScadenzaMezzo"("vehicleId", "tipo", "scadenza", "soglia");
ALTER TABLE "AvvisoScadenzaMezzo" ADD CONSTRAINT "AvvisoScadenzaMezzo_vehicleId_fkey" FOREIGN KEY ("vehicleId") REFERENCES "Vehicle"("id") ON DELETE CASCADE ON UPDATE CASCADE;
