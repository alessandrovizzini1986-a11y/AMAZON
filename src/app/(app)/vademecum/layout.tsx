import { requireUser } from "@/lib/auth";
import { assertCan, can } from "@/lib/rbac";
import { CATEGORIES, docHref, getAllDocs } from "@/lib/vademecum";
import { VademecumNav, type NavGroup } from "./VademecumNav";
import { VademecumSearch } from "./VademecumSearch";
import { VademecumOffline } from "./VademecumContent";

// stampa in A4 orizzontale solo per le pagine del vademecum
const PRINT_CSS = "@media print { @page { size: A4 landscape; margin: 12mm; } body { background: #fff; } }";

export default async function VademecumLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  // chi segue le penali di GLS apre solo la pagina delle penali: niente elenco e ricerca di pagine che non gli si aprono
  if (can(user, "gls.penali")) return <><style>{PRINT_CSS}</style>{children}</>;
  assertCan(user, "vademecum.view");

  const docs = getAllDocs();
  const groups: NavGroup[] = CATEGORIES.map((category) => ({
    category,
    pages: docs
      .filter((d) => d.category === category)
      .map((d) => ({ href: docHref(d.slug), title: d.slug === "index" ? "Introduzione" : d.title })),
  })).filter((g) => g.pages.length > 0);

  return (
    <div>
      <style>{PRINT_CSS}</style>
      <VademecumOffline />
      {/* ricerca sempre raggiungibile: resta sotto la barra del sito mentre si scorre */}
      <div className="sticky top-14 z-10 -mx-4 mb-4 bg-surface px-4 py-2 print:hidden md:top-[68px] md:-mx-8 md:mb-6 md:px-8">
        <VademecumSearch />
      </div>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[240px_minmax(0,1fr)] lg:gap-10 print:block">
        <aside className="print:hidden lg:sticky lg:top-[148px] lg:max-h-[calc(100vh-10rem)] lg:self-start lg:overflow-y-auto">
          <VademecumNav groups={groups} />
        </aside>
        <div className="min-w-0">{children}</div>
      </div>
    </div>
  );
}
