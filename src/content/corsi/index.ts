import type { Corso } from "@/domain/corsi/corsi";
import { CORSO_TRACKING } from "./tracking";
import { CORSO_STIMA } from "./stima";
import { CORSO_GLS } from "./gls";
import { CORSO_COMPLIANCE } from "./compliance";
import { CORSO_PENALI_GLS } from "./penaliGls";
import { CORSO_CENSIMENTO_SIM } from "./censimentoSim";

/** Tutti i corsi, nell'ordine in cui compaiono in Aiuto → Corsi. Per aggiungerne uno: nuovo file qui accanto e una riga in questo elenco. */
export const CORSI: Corso[] = [CORSO_TRACKING, CORSO_GLS, CORSO_PENALI_GLS, CORSO_STIMA, CORSO_COMPLIANCE, CORSO_CENSIMENTO_SIM];
export const corso = (id: string) => CORSI.find((c) => c.id === id) ?? null;
