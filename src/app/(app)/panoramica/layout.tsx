import { SchedePanoramica } from "./SchedePanoramica";

/**
 * Panoramiche per area (titolare 16/12/2026). Ogni pagina controlla da sé chi può aprirla: tutte solo il super admin (ci sono costi e
 * persone), tranne i Mezzi, che senza i costi li vede chi vede i mezzi.
 */
export default function PanoramicaLayout({ children }: { children: React.ReactNode }) {
  return <div><SchedePanoramica />{children}</div>;
}
