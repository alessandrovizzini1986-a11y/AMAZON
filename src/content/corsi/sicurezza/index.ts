import type { Percorso } from "@/domain/corsi/percorso";
import { FERMATE } from "./fermate";
import { CARTE } from "./carte";
import { DOMANDE } from "./domande";

/** «Il giro sicuro»: il percorso sulla sicurezza dal materiale QHSE del 17/12/2026 (docs/corsi/PROMPT_corso_sicurezza_hse.md). */
export const GIRO_SICURO: Percorso = {
  id: "sicurezza",
  titolo: "Il giro sicuro",
  descrizione: "Quindici fermate brevi su infortuni, cadute, freddo, strada e le sei Golden Rule nuove: si indovina, si guarda, si tocca. Le domande solo alla fine.",
  fermate: FERMATE, carte: CARTE, domande: DOMANDE,
};
