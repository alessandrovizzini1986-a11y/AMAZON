-- Ore di Accordo del tracking, separate (Adecco non le paga come ore lavorate)
ALTER TABLE "TrackingPersonaMese" ADD COLUMN "oreAccordo" DOUBLE PRECISION NOT NULL DEFAULT 0;
