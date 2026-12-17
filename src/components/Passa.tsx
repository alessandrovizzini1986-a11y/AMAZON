"use client";

/**
 * Non disegna niente: restituisce i figli così come sono. Serve nel guscio delle pagine (AppShell), tra un elemento della
 * pagina (div, header, nav) e i suoi figli.
 *
 * Perché (17/12/2026): il server manda i pezzi grandi del guscio in righe separate, e React li riceve uno dopo l'altro.
 * Se l'accensione della pagina nel browser parte quando una di quelle righe non è ancora arrivata, React aspetta e poi
 * riprova. Nella versione di React che sta dentro Next 15, quando chi aspetta è un elemento della pagina la ripresa parte
 * dal posto sbagliato: errore «Minified React error #418», la pagina viene ridisegnata da capo nel browser e in console
 * restano gli errori «parentNode». Se chi aspetta è un componente come questo, la ripresa è giusta. Il difetto è corretto
 * nel React di Next 16: quando il sito passa a Next 16 questo file si può togliere.
 *
 * Regola: in AppShell ogni elemento con più figli ha i figli dentro <Passa>.
 */
export function Passa({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
