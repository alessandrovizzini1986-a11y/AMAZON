"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requireSuperAdmin, requireUser } from "@/lib/auth";
import { assertCan } from "@/lib/rbac";
import { audit } from "@/lib/audit";
import { nuovoCodiceConnettore, togliCodiceConnettore } from "@/lib/connettore/codice";

const VALE_SOSTE = "Vale dal prossimo giro della notte, che rifà gli ultimi 7 giorni: i giorni prima restano com'erano, a meno che il log di GLS non dica qualcosa di nuovo su chi guidava.";

export async function updateConfigAction(key: string, formData: FormData) {
  const user = await requireUser();
  assertCan(user, "config.manage");

  const row = await db.appConfig.findUniqueOrThrow({ where: { key } });
  const value = String(formData.get("value") ?? "").trim();

  // validazione per tipo dichiarato
  // un valore sbagliato torna alla pagina con un messaggio, non alla pagina di errore
  const errore = (msg: string) => redirect(`/config?errore=${encodeURIComponent(msg)}&chiave=${encodeURIComponent(key)}`);
  if (row.type === "number" && (value === "" || Number.isNaN(Number(value)))) {
    errore(`"${value}" non è un numero valido`);
  }
  if (row.type === "number[]") {
    let ok = false;
    try {
      const arr = JSON.parse(value);
      ok = Array.isArray(arr) && !arr.some((n) => typeof n !== "number");
    } catch { ok = false; }
    if (!ok) errore(`"${value}" non è un elenco di numeri valido (es. [30,15,7])`);
  }

  // stessi controlli dell'anteprima (elenchi di testi, utenti, station, orario): un valore sbagliato non si salva
  const { errore: sbagliato } = await anteprimaConfig(key, value);
  if (sbagliato) errore(sbagliato);
  await db.appConfig.update({ where: { key }, data: { value, updatedById: user.id } });
  await audit({
    userId: user.id,
    action: "config.update",
    entity: "AppConfig",
    entityId: key,
    meta: { before: row.value, after: value },
  });
  revalidatePath("/config");
  redirect(`/config?salvato=${encodeURIComponent(key)}`);
}

/**
 * Anteprima di una modifica, prima di salvarla (prompt «sito intelligente», fase 5): il valore si controlla come al
 * salvataggio e si dice cosa cambia: nomi degli utenti aggiunti e tolti, station che non esistono, e per le soglie
 * l'effetto sui dati di oggi dove si può contare. Non salva niente.
 */
export async function anteprimaConfig(key: string, value: string): Promise<{ errore: string | null; righe: string[] }> {
  const user = await requireUser();
  assertCan(user, "config.manage");
  const row = await db.appConfig.findUniqueOrThrow({ where: { key } });
  const v = value.trim(), prima = row.value;
  if (v === prima) return { errore: null, righe: [] };
  const n = (x: number) => x.toLocaleString("it-IT");
  if (row.type === "number") {
    if (v === "" || Number.isNaN(Number(v))) return { errore: `"${v}" non è un numero`, righe: [] };
    const a = Number(prima), b = Number(v), righe = [`Da ${n(a)} a ${n(b)}${a ? ` (${b > a ? "+" : ""}${Math.round(((b - a) / a) * 100)}%)` : ""}.`];
    if (key === "telematica.case.raggioMetri") {
      const da = new Date(Date.now() - 60 * 864e5);
      const [tutte, conMetri] = await Promise.all([
        db.notteFuoriBase.count({ where: { creatoIl: { gte: da } } }).catch(() => 0),
        db.notteFuoriBase.findMany({ where: { creatoIl: { gte: da }, metri: { not: null } }, select: { metri: true } }).catch(() => [] as { metri: number | null }[]),
      ]);
      const fuori = conMetri.filter((x) => (x.metri ?? 0) > b).length;
      righe.push(b < a ? `Delle ${n(tutte)} notti degli ultimi 60 giorni, ${n(fuori)} erano in una via vicina più lontana di ${n(b)} m: con il valore nuovo non conterebbero più.` : `Le notti degli ultimi 60 giorni restano le stesse (${n(tutte)}); quelle nuove in vie fino a ${n(b)} m compaiono dal prossimo controllo della sera o con «Ricalcola».`);
    }
    if (key.startsWith("telematica.soste.")) {
      const minuti = key.endsWith("Minuti");
      if (b < (minuti ? 5 : 0)) return { errore: minuti ? "scrivi almeno 5 minuti: più corte sono le consegne normali" : "i metri non possono essere meno di zero", righe: [] };
      righe.push(VALE_SOSTE);
    }
    if (key === "portale.sogliaPacchi") {
      const da = new Date(Date.now() - 28 * 864e5).toISOString().slice(0, 10);
      const [ca, cb] = await Promise.all([a, b].map((s) => db.rottaGiorno.count({ where: { data: { gte: da }, pacchiConsegnati: { gt: s } } }).catch(() => 0)));
      righe.push(`Rotte del portale degli ultimi 28 giorni con più pacchi consegnati della soglia: ${n(ca)} oggi, ${n(cb)} con il valore nuovo (${cb - ca >= 0 ? "+" : ""}${n(cb - ca)}). Cambia il confronto rotte contro forecast in Rotte fatte.`);
    }
    return { errore: null, righe };
  }
  if (row.type === "string[]") {
    let xs: unknown;
    try { xs = JSON.parse(v); } catch { return { errore: 'non è un elenco valido: scrivilo come ["…", "…"]', righe: [] }; }
    if (!Array.isArray(xs) || xs.some((x) => typeof x !== "string")) return { errore: 'non è un elenco di testi: scrivilo come ["…", "…"]', righe: [] };
    const vecchi: string[] = (() => { try { const p = JSON.parse(prima); return Array.isArray(p) ? p : []; } catch { return []; } })();
    const nuovi = xs as string[];
    const piu = nuovi.filter((x) => !vecchi.includes(x)), meno = vecchi.filter((x) => !nuovi.includes(x));
    if (key.endsWith(".utenti")) {
      const u = await db.user.findMany({ where: { id: { in: [...piu, ...meno] } }, select: { id: true, firstName: true, lastName: true } });
      const nome = (id: string) => { const x = u.find((y) => y.id === id); return x ? `${x.firstName} ${x.lastName}` : null; };
      const ignoti = piu.filter((id) => !nome(id));
      return { errore: ignoti.length ? `utenti che non esistono: ${ignoti.join(", ")}` : null, righe: [piu.length ? `Aggiunti: ${piu.map((id) => nome(id) ?? id).join(", ")}.` : "", meno.length ? `Tolti: ${meno.map((id) => nome(id) ?? id).join(", ")}.` : ""].filter(Boolean) };
    }
    if (/station|stazioni/i.test(key)) {
      const codici = new Set([...(await db.station.findMany({ select: { code: true } })).map((s) => s.code), "GLS"]);
      const ignote = nuovi.filter((x) => !codici.has(x.toUpperCase()));
      return { errore: ignote.length ? `station che non esistono: ${ignote.join(", ")}` : null, righe: [piu.length ? `Aggiunte: ${piu.join(", ")}.` : "", meno.length ? `Tolte: ${meno.join(", ")}.` : "", key === "telematica.soste.station" && piu.length + meno.length ? VALE_SOSTE : ""].filter(Boolean) };
    }
    if (key === "completezza.responsabili") {
      const { responsabili } = await import("@/domain/completezza");
      const r = responsabili(nuovi), scartate = nuovi.filter((x) => !Object.keys(responsabili([x])).length);
      return { errore: null, righe: [`${Object.keys(r).length} dati con un responsabile: ${Object.entries(r).map(([k, nome]) => `${k} → ${nome}`).join(" · ") || "nessuno"}.`, ...(scartate.length ? [`Righe ignorate (non nella forma «id: nome» o con un id che non esiste): ${scartate.join(" · ")}.`] : [])] };
    }
    return { errore: null, righe: [piu.length ? `Aggiunti: ${piu.join(", ")}.` : "", meno.length ? `Tolti: ${meno.join(", ")}.` : ""].filter(Boolean) };
  }
  if (key === "portale.orarioGiro") {
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(v)) return { errore: "scrivi l'ora come HH:MM (per esempio 14:00)", righe: [] };
    return { errore: null, righe: [`Il promemoria del giro del portale e i solleciti del tracking partiranno nell'ora delle ${v.slice(0, 2)} (ora di Roma), invece che delle ${prima.slice(0, 2)}. Contano solo le ore: i minuti no.`] };
  }
  return { errore: null, righe: [`Da «${prima}» a «${v}».`] };
}

export type StatoConnettore = { codice?: string; errore?: string };

/** Genera il codice del connettore per Claude: si vede solo in questa risposta, nel registro va solo il fatto che è stato generato. */
export async function generaCodiceConnettore(_prima: StatoConnettore, _dati: FormData): Promise<StatoConnettore> {
  const user = await requireSuperAdmin();
  try {
    const codice = await nuovoCodiceConnettore();
    await audit({ userId: user.id, action: "connettore.genera", entity: "ConnettoreClaude" });
    revalidatePath("/config");
    return { codice };
  } catch { return { errore: "Codice non generato: riprova." }; }
}

/** Toglie l'accesso: il codice di adesso smette di valere subito. */
export async function togliCodiceConnettoreAction(_prima: StatoConnettore, _dati: FormData): Promise<StatoConnettore> {
  const user = await requireSuperAdmin();
  await togliCodiceConnettore();
  await audit({ userId: user.id, action: "connettore.togli", entity: "ConnettoreClaude" });
  revalidatePath("/config");
  return {};
}
