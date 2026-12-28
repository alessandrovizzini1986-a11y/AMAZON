import { notFound } from "next/navigation";
import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { assertCan, can } from "@/lib/rbac";
import { CASA_PENALI, ISTRUZIONI_PENALI } from "@/domain/gls/accessoPenali";
import { PageHeader } from "@/components/ui";
import { getDoc, getPages, renderMarkdown } from "@/lib/vademecum";
import { VademecumContent } from "../VademecumContent";

export function generateStaticParams() {
  return getPages().map((d) => ({ slug: d.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const doc = getDoc((await params).slug);
  return { title: doc ? `${doc.title} — Istruzioni` : "Istruzioni" };
}

function fmtUpdated(iso: string): string {
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : iso;
}

export default async function VademecumPage({ params }: { params: Promise<{ slug: string }> }) {
  const user = await requireUser(), { slug } = await params;
  // il layout non basta, vedi ../page.tsx. Chi segue le penali di GLS legge solo quella pagina
  const soloPenali = can(user, "gls.penali") && `/vademecum/${slug}` === ISTRUZIONI_PENALI;
  if (!soloPenali) assertCan(user, "vademecum.view");
  const doc = slug === "index" ? null : getDoc(slug);
  if (!doc) notFound();

  const pages = getPages();
  const i = pages.findIndex((p) => p.slug === doc.slug);
  const prev = pages[i - 1];
  const next = pages[i + 1];

  return (
    <article>
      <PageHeader pagina="/vademecum" poi={doc.category} title={doc.title} subtitle={`Aggiornato il ${fmtUpdated(doc.updated)}`} />
      {/* HTML prodotto da renderMarkdown, già sanificato con whitelist */}
      <VademecumContent html={renderMarkdown(doc.content, { sigle: doc.slug !== "18-glossario" })} />
      {soloPenali ? <p className="mt-12 border-t border-line pt-6 print:hidden"><Link href={CASA_PENALI} className="btn-secondary">← Controllo di ogni mattina</Link></p> : <nav className="mt-12 flex flex-wrap justify-between gap-3 border-t border-line pt-6 print:hidden" aria-label="Pagine vicine">
        {prev ? (
          <Link href={`/vademecum/${prev.slug}`} className="btn-secondary">← {prev.title}</Link>
        ) : <span />}
        {next && <Link href={`/vademecum/${next.slug}`} className="btn-secondary">{next.title} →</Link>}
      </nav>}
    </article>
  );
}
