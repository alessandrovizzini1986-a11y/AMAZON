/**
 * Archivio condiviso nel browser: manda al sito i file trascinati nelle pagine (compressi, a parti)
 * e li riprende quando servono. Non blocca mai la pagina: se qualcosa non va, il file resta sul PC.
 */
import { caricaParteFile, type FileSulSito } from "./fileCondivisiServer";
import { comprimi, comprimibile, decomprimi } from "./compressione";
import { dividi, unisci } from "@/domain/presenze/condivisi";

/** Oltre questa dimensione un file resta solo sul PC. */
export const MAX_CONDIVISO = 25 * 1024 * 1024;

async function sha256(buf: ArrayBuffer) {
  return [...new Uint8Array(await crypto.subtle.digest("SHA-256", buf))].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** Manda i file al sito. Restituisce quanti ora ci sono. */
export async function condividi(files: File[], dove: { sezione: string; pagina: string; riservato: boolean }): Promise<number> {
  if (!comprimibile()) return 0;
  let ok = 0;
  for (const f of files) {
    if (f.size > MAX_CONDIVISO) continue;
    try {
      const buf = await f.arrayBuffer();
      const hash = await sha256(buf);
      const compresso = await comprimi(new Uint8Array(buf));
      const parti = dividi(compresso);
      const testata = JSON.stringify({ hash, nome: f.name, tipo: f.type || "application/octet-stream", dimensione: f.size, sezione: dove.sezione.slice(0, 200), pagina: dove.pagina, riservato: dove.riservato, parti: parti.length, size: compresso.length });
      for (const [n, p] of parti.entries()) {
        const fd = new FormData();
        fd.set("testata", testata); fd.set("n", String(n)); fd.set("dati", new Blob([p as BlobPart]));
        const r = await caricaParteFile(fd);
        if (r.stato !== "parte") break;
      }
      ok++;
    } catch { /* resta sul PC */ }
  }
  return ok;
}

/** Scarica un file condiviso e lo rimette com'era. */
export async function scaricaCondiviso(f: Pick<FileSulSito, "hash" | "nome" | "tipo" | "parti">): Promise<File> {
  const parti: Uint8Array[] = [];
  for (let n = 0; n < f.parti; n++) {
    const r = await fetch(`/api/file-condivisi/${f.hash}/${n}`, { cache: "no-store" });
    if (!r.ok) throw new Error(r.status === 404 ? "non è più sul sito" : `errore ${r.status}`);
    parti.push(new Uint8Array(await r.arrayBuffer()));
  }
  const dati = await decomprimi(unisci(parti));
  return new File([dati as BlobPart], f.nome, { type: f.tipo });
}
