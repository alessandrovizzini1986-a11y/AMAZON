import Link from "next/link";
import { PageHeader } from "@/components/ui";
import { CATEGORIES, getDoc, getPages, renderMarkdown } from "@/lib/vademecum";
import { VademecumContent } from "./VademecumContent";

export const metadata = { title: "Vademecum — FleetDSP" };

export default function VademecumIndexPage() {
  const intro = getDoc("index");
  const pages = getPages();

  return (
    <div>
      <PageHeader eyebrow="Aiuto · Vademecum" title={intro?.title ?? "Vademecum"} />
      {intro && (
        // HTML prodotto da renderMarkdown, già sanificato con whitelist
        <VademecumContent className="card mb-8 p-5 md:p-7" html={renderMarkdown(intro.content)} />
      )}
      {/* da lg in su lo stesso elenco è già nella colonna accanto (VademecumNav): i riquadri servono dove la colonna non si vede */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:hidden">
        {CATEGORIES.map((category) => {
          const list = pages.filter((p) => p.category === category);
          if (list.length === 0) return null;
          return (
            <section key={category} className="card p-5">
              <h2 className="text-xs font-semibold uppercase tracking-[0.08em] text-ink-muted">{category}</h2>
              <ul className="mt-3 flex flex-col gap-2">
                {list.map((p) => (
                  <li key={p.slug}>
                    <Link href={`/vademecum/${p.slug}`} className="font-semibold text-brand hover:underline">
                      {p.title}
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
    </div>
  );
}
