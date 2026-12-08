"use client";

import { createContext, useContext } from "react";
import { bloccato } from "./navModel";

const Nascoste = createContext<string[]>([]);

/** Le voci di menu che questo utente non può aprire: le "i" non propongono come fonte una pagina che non vedrebbe. */
export function FontiVisibili({ nascoste, children }: { nascoste: string[]; children: React.ReactNode }) {
  return <Nascoste.Provider value={nascoste}>{children}</Nascoste.Provider>;
}
/** Dice se l'utente può aprire quella pagina. */
export function usePuoAprire() {
  const n = useContext(Nascoste);
  return (href: string) => !bloccato(href.split(/[?#]/)[0], n);
}
