import { SchedeAmazon } from "../schedeAmazon";

/** Dal 24/12/2026 i documenti per Amazon stanno nel gruppo Amazon: la stessa riga di schede delle altre pagine. Chi ha il solo ruolo Compliance non ha altre pagine, quindi non ha la riga. */
export default function ComplianceLayout({ children }: { children: React.ReactNode }) {
  return <><SchedeAmazon />{children}</>;
}
