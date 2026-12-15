import Link from "next/link";
import { pezziConSigle, sigleDi } from "@/content/glossario";

/**
 * Testo con le sigle spiegate: la prima volta che compare una sigla del glossario è sottolineata a puntini,
 * il passaggio del mouse (o il tocco lungo) mostra il significato e il clic apre il Glossario.
 */
export function ConSigle({ testo }: { testo: string }) {
  return (
    <>
      {pezziConSigle(testo).map((p, i) =>
        typeof p === "string" ? p : (
          <Link key={i} href={p.link ?? `/vademecum/18-glossario#${p.tema.toLowerCase().replace(/ /g, "-")}`} className="text-inherit no-underline">
            <abbr title={`${p.nome}: ${p.spiega}`} className="cursor-help underline decoration-dotted underline-offset-2">{p.sigla}</abbr>
          </Link>
        ),
      )}
    </>
  );
}

/** La riga «Sigle: DS = Delivery Station · CDC = Centro di costo» in fondo a una «i»: niente da indovinare. */
export function RigaSigle({ testi }: { testi: (string | undefined)[] }) {
  const s = sigleDi(...testi);
  if (!s.length) return null;
  return <span className="mt-1.5 block text-ink-muted"><b>Sigle:</b> {s.map((v, i) => <span key={v.sigla}>{i > 0 && " · "}<b>{v.sigla}</b> = {v.nome.charAt(0).toLowerCase() + v.nome.slice(1)}</span>)}</span>;
}
