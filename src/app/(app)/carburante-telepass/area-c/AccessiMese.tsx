import { Guida } from "@/components/Guida";
import { ThSpiegato } from "@/components/ThSpiegato";
import { Quota } from "@/components/Quota";
import { MESI } from "@/domain/telepass/comune";

export type MeseAreaC = { mese: string; accessi: number; euro: number; targhe: number; corretti: number; fatturato: number | null };
export type TargaAreaC = { targa: string; accessi: number; euro: number };

const eur = (x: number) => x.toLocaleString("it-IT", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const nomeMese = (m: string) => `${MESI[Number(m.slice(5, 7))]} ${m.slice(0, 4)}`;

/** Accessi all'Area C di Milano mese per mese e targhe che entrano di più, dalle elaborazioni Telepass salvate. */
export function AccessiMese({ mesi, targhe }: { mesi: MeseAreaC[]; targhe: TargaAreaC[] }) {
  const tot = mesi.reduce((a, m) => ({ accessi: a.accessi + m.accessi, euro: a.euro + m.euro }), { accessi: 0, euro: 0 });
  const fattTot = mesi.every((m) => m.fatturato) ? mesi.reduce((a, m) => a + (m.fatturato ?? 0), 0) : null;
  return (
    <section className="card mt-6 overflow-x-auto p-4 md:p-5">
      <h2 className="mb-1 text-[19px] font-semibold">Accessi Area C mese per mese<Guida
        cosa={"Quante volte i nostri furgoni sono entrati nell'Area C di Milano ogni mese e quanto è costato, con le targhe che entrano di più."}
        da={"le elaborazioni Telepass salvate in Telepass, fuel card e Area C → Telepass del mese: ogni transazione pagata con la targa è un accesso Area C."}
        come={"Ogni accesso vale 7,50 € e va a DLO4 (regola del 3/11/2026): anche quelli che Telepass ha scritto a 4,50 € si contano a 7,50 €. La percentuale è sul fatturato Amazon di DLO4 dello stesso mese."}
        perche={"Per avere il costo dell'Area C mese per mese senza aspettare il consuntivo contabile, e per sapere quali furgoni entrano più spesso a Milano."} /></h2>
      {mesi.length === 0 ? <p className="text-sm text-ink-muted">Nessun accesso salvato: si salvano elaborando il file Telepass del mese.</p> : (
        <>
          <p className="mb-3 text-sm text-ink-muted">{tot.accessi.toLocaleString("it-IT")} accessi in {mesi.length} mesi = {eur(tot.euro)} € <Quota valore={tot.euro} base={fattTot} su="del fatturato DLO4" /></p>
          <table className="table-base mb-5 text-sm">
            <thead><tr>
              <ThSpiegato cosa="Il mese delle transazioni Telepass.">Mese</ThSpiegato>
              <ThSpiegato cosa="Gli ingressi nell'Area C del mese." come="Transazioni pagate con la targa nel file Telepass del mese." da="elaborazioni Telepass salvate">Accessi</ThSpiegato>
              <ThSpiegato cosa="Il costo dell'Area C del mese." come="Accessi × 7,50 €." da="elaborazioni Telepass salvate">Costo €</ThSpiegato>
              <ThSpiegato cosa="Quanti furgoni diversi sono entrati almeno una volta." come="Targhe distinte tra gli accessi del mese." da="elaborazioni Telepass salvate">Targhe</ThSpiegato>
              <ThSpiegato cosa="Accessi che Telepass ha fatturato a un importo diverso da 7,50 €, contati comunque a 7,50 €." come="Accessi con l'importo del file diverso da 7,50 €." da="elaborazioni Telepass salvate">Importo corretto</ThSpiegato>
            </tr></thead>
            <tbody>
              {mesi.map((m) => (
                <tr key={m.mese}><td className="font-semibold">{nomeMese(m.mese)}</td><td>{m.accessi.toLocaleString("it-IT")}</td><td className="font-mono">{eur(m.euro)} <Quota valore={m.euro} base={m.fatturato} su="del fatt. DLO4" /></td><td>{m.targhe}</td><td className={m.corretti ? "text-warn" : "text-ink-faint"}>{m.corretti || "—"}</td></tr>
              ))}
              <tr className="font-semibold"><td>Totale</td><td>{tot.accessi.toLocaleString("it-IT")}</td><td className="font-mono">{eur(tot.euro)}</td><td /><td>{mesi.reduce((a, m) => a + m.corretti, 0) || "—"}</td></tr>
            </tbody>
          </table>
          <h3 className="mb-2 text-sm font-semibold">Le targhe che entrano di più (tutti i mesi salvati)</h3>
          <table className="table-base text-sm">
            <thead><tr>
              <ThSpiegato cosa="La targa del furgone che è entrato in Area C.">Targa</ThSpiegato>
              <ThSpiegato cosa="Gli ingressi della targa in tutti i mesi salvati." da="elaborazioni Telepass salvate">Accessi</ThSpiegato>
              <ThSpiegato cosa="Il costo degli ingressi della targa." come="Accessi × 7,50 €." da="elaborazioni Telepass salvate">Costo €</ThSpiegato>
            </tr></thead>
            <tbody>{targhe.map((t) => <tr key={t.targa}><td className="font-mono">{t.targa}</td><td>{t.accessi}</td><td className="font-mono">{eur(t.euro)} <Quota valore={t.euro} base={tot.euro} su="dell'Area C" /></td></tr>)}</tbody>
          </table>
        </>
      )}
    </section>
  );
}
