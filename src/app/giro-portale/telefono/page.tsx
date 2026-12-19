import { GiroTelefono } from "./GiroTelefono";

export const metadata = { title: "Giro del portale Amazon — FleetDSP", robots: { index: false, follow: false } };

/**
 * Il giro del portale fatto dal telefono (titolare 19/12/2026). Il preferito mette questa pagina in un riquadro sopra la
 * pagina di logistics.amazon.it, nella stessa scheda: sul telefono due schede non lavorano insieme, quella in secondo
 * piano viene messa in pausa. La pagina è un guscio senza dati e senza accesso: per fare il giro si collega al sito con un
 * biglietto (pulsante «Collega»), che vale solo per le azioni del giro.
 */
export default function GiroTelefonoPage() {
  return (
    <main className="mx-auto max-w-xl p-4">
      <h1 className="mb-1 text-lg font-bold">Giro del portale Amazon</h1>
      <GiroTelefono />
    </main>
  );
}
