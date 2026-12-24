"use client";

import { useState } from "react";
import { AggiornaClient } from "./AggiornaClient";
import { FatturaMese } from "./FatturaMese";
import { improntaFile, type CostoSalvato } from "./sintesi";

/**
 * Le due parti della pagina. La fattura Europcar serve a tutte e due: chi la mette tra i file della flotta la passa alla parte
 * di sotto con un pulsante, senza cercarla e trascinarla di nuovo, e la parte di sopra sa quando il costo del mese è salvato.
 */
export function DueParti({ riconsegne, costi }: { riconsegne: boolean; costi: boolean }) {
  const [passata, setPassata] = useState<{ file: File } | null>(null);
  const [salvate, setSalvate] = useState<CostoSalvato[]>([]);
  return (
    <>
      <h2 className="text-[19px] font-semibold">Quali targhe sono cambiate?</h2>
      <AggiornaClient riconsegne={riconsegne} costi={costi} costiSalvati={salvate} onCostoMese={(file) => setPassata({ file })} />
      <FatturaMese passata={passata} onSalvata={(f, mese) => setSalvate((x) => [...x, { impronta: improntaFile(f), mese }])} />
    </>
  );
}
