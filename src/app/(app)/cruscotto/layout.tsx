import { SchedePanoramica } from "../panoramica/SchedePanoramica";

/** Il Cruscotto è la prima scheda di «Tutta l'azienda» (24/12/2026): la stessa riga delle panoramiche. */
export default function CruscottoLayout({ children }: { children: React.ReactNode }) {
  return <div><SchedePanoramica />{children}</div>;
}
