import Link from "next/link";

/** Un avviso con la pagina che nomina da toccare: «caricali in Archivio file». Chi fa il giro del portale trova anche quello. */
export function ConCollegamento({ testo, giro = false }: { testo: string; giro?: boolean }) {
  const [parola, href] = testo.includes("Archivio file") ? ["Archivio file", "/presenze/archivio"] : giro && testo.includes("giro del portale") ? ["giro del portale", "/portale-amazon"] : ["", ""];
  if (!parola) return <>{testo}</>;
  const i = testo.indexOf(parola);
  return <>{testo.slice(0, i)}<Link href={href} className="font-semibold underline">{parola}</Link>{testo.slice(i + parola.length)}</>;
}
