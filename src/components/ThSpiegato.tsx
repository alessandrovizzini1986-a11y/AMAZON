import { Suggerimento } from "@/components/Suggerimento";
import { RigaSigle } from "@/components/Sigle";

/**
 * Titolo di colonna con la "i": passando sopra (o toccando) dice cosa si legge, come si calcola e da dove viene il dato.
 * Regola del titolare (9/12/2026): ogni colonna delle tabelle nuove ha la sua spiegazione.
 */
export function ThSpiegato({ children, cosa, come, da, className, colSpan, rowSpan }: { children: React.ReactNode; cosa: string; come?: string; da?: string; className?: string; colSpan?: number; rowSpan?: number }) {
  return (
    <th className={className} colSpan={colSpan} rowSpan={rowSpan} scope="col">
      <span className="inline-flex items-center whitespace-nowrap">
        {children}
        <Suggerimento etichetta={`Cosa vuol dire «${typeof children === "string" ? children : "questa colonna"}»?`}>
          <span className="block whitespace-normal">
            <span className="block">{cosa}</span>
            {come && <span className="mt-1.5 block"><strong>Come si calcola:</strong> {come}</span>}
            {da && <span className="mt-1.5 block text-ink-muted"><strong>Da dove viene:</strong> {da}</span>}
            <RigaSigle testi={[typeof children === "string" ? children : undefined, cosa, come, da]} />
          </span>
        </Suggerimento>
      </span>
    </th>
  );
}
