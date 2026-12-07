import { Suggerimento } from "./Suggerimento";

/**
 * La "i" standard accanto a un titolo o a un numero: dice cosa si sta guardando, da dove arriva il dato,
 * come è calcolato e perché è lì. Regola del titolare: ogni pagina nuova la mette su ogni riquadro e tabella.
 */
export function Guida({ cosa, da, come, perche }: { cosa: string; da: string; come?: string; perche?: string }) {
  return (
    <Suggerimento etichetta="Cosa sto guardando?">
      <span className="block"><b>Cosa vedi:</b> {cosa}</span>
      <span className="mt-1.5 block"><b>Da dove arriva:</b> {da}</span>
      {come && <span className="mt-1.5 block"><b>Come si calcola:</b> {come}</span>}
      {perche && <span className="mt-1.5 block"><b>Perché è qui:</b> {perche}</span>}
    </Suggerimento>
  );
}
