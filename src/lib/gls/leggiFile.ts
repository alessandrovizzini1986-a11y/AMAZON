import type { Prisma } from "@prisma/client";
import { fogliDelFile, matriceFoglio } from "@/lib/fatture/xlsxStream";
import { targaPulita } from "@/domain/gls/rotte";
import { classificaTesto, consegnePerPda, controlliConsegne, controlliRitiriOrario, controlliRitiriPannello, decodificaGls, leggiConsegne, leggiRitiriOrario, leggiRitiriPannello, ritiriPerZona } from "@/domain/gls/lettoriTxt";
import { CAMPI_REPORT, FOGLIO_DI, classificaXlsx, controlliForecast, controlliLog, controlliReport, leggiForecastGls, leggiLogGiornaliero, leggiReportGiornaliero, reportCompilato } from "@/domain/gls/lettoriXlsx";
import { abbinaAutista, autistaDaSalvare, autistiDelLog, type PersonaGls } from "@/domain/gls/autisti";
import type { TipoFile } from "@/domain/gls/fileGls";

/**
 * Riconosce e legge un file di GLS che non è un mandato, e prepara quello che va scritto nel database. Sta a parte da
 * `file.ts` perché non tocca il database e non è «server-only»: lo usano il caricamento del sito (`elaboraFileGls`) e lo
 * script della sessione (`scripts/carica-file-gls-neon.mts`), così le due strade leggono e scrivono le stesse cose.
 */

const n = (x: number) => x.toLocaleString("it-IT", { useGrouping: "always" } as unknown as Intl.NumberFormatOptions);
const eZip = (b: Uint8Array) => b[0] === 0x50 && b[1] === 0x4b && b[2] === 0x03 && b[3] === 0x04;
const spezza = <T,>(xs: T[], k: number) => Array.from({ length: Math.ceil(xs.length / k) }, (_, i) => xs.slice(i * k, i * k + k));

/**
 * Quello che un file dice, già pronto per essere scritto. `scrivi` non parte se i controlli non sono superati. `persone` = le
 * persone GLS che il sito conosce: servono solo al log, per sapere chi guidava. Del nome scritto nel log resta la sola chiave
 * della persona riconosciuta (`src/domain/gls/autisti.ts`).
 */
export type Letto = {
  tipo: Exclude<TipoFile, "MANDATO">; dal: string | null; al: string | null; giorni: string[]; righe: number;
  falliti: string[]; note: string[]; riassunto: string;
  scrivi: (tx: Prisma.TransactionClient, fileId: string, persone: PersonaGls[]) => Promise<void>;
};

const distinti = (xs: (string | null)[]) => [...new Set(xs.filter((x): x is string => !!x))].sort();

/** Riconosce e legge un file che non è un mandato. Ritorna il tipo speciale quando non c'è niente da leggere. */
export async function leggiFileGls(bytes: Uint8Array): Promise<Letto | "NON_RICONOSCIUTO" | "STAMPA_SBAGLIATA" | "STATO_PARCO" | "MANDATO"> {
  if (eZip(bytes)) {
    const fogli = await fogliDelFile(bytes).catch(() => null);
    if (!fogli?.length) return "NON_RICONOSCIUTO";
    const tipo = classificaXlsx(fogli, fogli.includes("LOG_GIORNALIERO") || fogli.includes("Stato parco") ? [] : (await matriceFoglio(bytes, fogli[0])).slice(0, 8));
    if (!tipo) return "NON_RICONOSCIUTO";
    if (tipo === "STATO_PARCO") return "STATO_PARCO";
    const m = await matriceFoglio(bytes, FOGLIO_DI[tipo] ?? fogli[0]);
    if (tipo === "LOG_GIORNALIERO") {
      const o = leggiLogGiornaliero(m), c = controlliLog(o), giorni = distinti(o.righe.map((r) => r.data));
      return {
        tipo, dal: giorni[0] ?? null, al: giorni[giorni.length - 1] ?? null, giorni, righe: o.righe.length, falliti: c.falliti, note: c.note,
        riassunto: `${n(o.righe.length)} righe, ${n(giorni.length)} giorni`,
        scrivi: async (tx, fileId, persone) => {
          for (const g of spezza(giorni, 400)) { await tx.glsLogGiro.deleteMany({ where: { data: { in: g } } }); await tx.glsMezzoGiorno.deleteMany({ where: { giorno: { in: g } } }); }
          const pos = new Map<string, number>(), autisti = autistiDelLog(m), abbina = abbinaAutista(persone);
          const righe = o.righe.map((r, i) => { const k = pos.get(r.data) ?? 0; pos.set(r.data, k + 1); return { ...r, n: k, ...autistaDaSalvare(autisti[i], abbina), fileId }; });
          for (const p of spezza(righe, 2000)) await tx.glsLogGiro.createMany({ data: p });
          // il furgone di ogni palmare giorno per giorno, come lo leggono le rotte elettriche di «Quanto costa una rotta?»
          const mezzi = new Map<string, { giorno: string; pda: number; targa: string }>();
          for (const r of o.righe) { const t = targaPulita(r.targa); if (t && r.pda > 0) mezzi.set(`${r.data}|${r.pda}|${t}`, { giorno: r.data, pda: r.pda, targa: t }); }
          for (const p of spezza([...mezzi.values()], 2000)) await tx.glsMezzoGiorno.createMany({ data: p, skipDuplicates: true });
        },
      };
    }
    if (tipo === "REPORT_GIORNALIERO") {
      const o = leggiReportGiornaliero(m), c = controlliReport(o), giorni = o.righe.filter(reportCompilato).map((r) => r.data).sort();
      return {
        tipo, dal: giorni[0] ?? null, al: giorni[giorni.length - 1] ?? null, giorni, righe: o.righe.length, falliti: c.falliti, note: c.note,
        riassunto: `${n(giorni.length)} giorni compilati`,
        scrivi: async (tx, fileId) => {
          await tx.glsReportGiorno.deleteMany({ where: { data: { in: o.righe.map((r) => r.data) } } });
          await tx.glsReportGiorno.createMany({ data: o.righe.map((r) => ({ data: r.data, ...Object.fromEntries(CAMPI_REPORT.map((k) => [k, r[k]])), mancanze: r.mancanze?.slice(0, 2000) ?? null, note: r.note?.slice(0, 2000) ?? null, fileId })) as Prisma.GlsReportGiornoCreateManyInput[] });
        },
      };
    }
    const o = leggiForecastGls(m), c = controlliForecast(o), giorni = o.righe.map((r) => r.data).sort();
    return {
      tipo: "FORECAST_GLS", dal: giorni[0] ?? null, al: giorni[giorni.length - 1] ?? null, giorni, righe: o.righe.length, falliti: c.falliti, note: c.note,
      riassunto: `${n(giorni.length)} giorni di previsione`,
      scrivi: async (tx, fileId) => {
        await tx.glsForecastGiorno.deleteMany({ where: { data: { in: giorni } } });
        await tx.glsForecastGiorno.createMany({ data: o.righe.map((r) => ({ data: r.data, fcast: r.fcast, fileId })) });
      },
    };
  }
  const tipo = classificaTesto(decodificaGls(bytes.subarray(0, 12000)).testo);
  if (!tipo) return "NON_RICONOSCIUTO";
  if (tipo === "MANDATO") return "MANDATO";
  if (tipo === "RITIRI_ALTRA_STAMPA") return "STAMPA_SBAGLIATA";
  if (tipo === "CONSEGNE") {
    const o = leggiConsegne(bytes), c = controlliConsegne(o), per = consegnePerPda(o);
    return {
      tipo, dal: o.data, al: o.data, giorni: o.data ? [o.data] : [], righe: o.righe.length, falliti: c.falliti, note: c.note,
      riassunto: `${n(o.righe.length)} spedizioni, ${n(per.length)} autisti`,
      scrivi: async (tx, fileId) => {
        await tx.glsConsegneGiorno.deleteMany({ where: { data: { in: distinti(per.map((r) => r.data)) } } });
        await tx.glsConsegneGiorno.createMany({ data: per.map((r) => ({ ...r, fileId })) });
      },
    };
  }
  if (tipo === "RITIRI_ORARIO") {
    const o = leggiRitiriOrario(bytes), c = controlliRitiriOrario(o), per = ritiriPerZona(o);
    return {
      tipo, dal: o.data, al: o.data, giorni: o.data ? [o.data] : [], righe: o.righe.length, falliti: c.falliti, note: c.note,
      riassunto: `${n(o.righe.length)} ritiri, ${n(per.length)} zone`,
      scrivi: async (tx, fileId) => {
        if (!o.data) return;
        await tx.glsRitiriZona.deleteMany({ where: { data: o.data } });
        await tx.glsRitiriZona.createMany({ data: per.map((r) => ({ ...r, fileId })) });
      },
    };
  }
  const o = leggiRitiriPannello(bytes), c = controlliRitiriPannello(o);
  return {
    tipo: "RITIRI_PANNELLO", dal: o.data, al: o.data, giorni: o.data ? [o.data] : [], righe: o.righe.length, falliti: c.falliti, note: c.note,
    riassunto: `${n(o.righe.length)} righe (palmare e zona)`,
    scrivi: async (tx, fileId) => {
      if (!o.data) return;
      await tx.glsPannelloGiorno.deleteMany({ where: { data: o.data } });
      await tx.glsPannelloGiorno.createMany({ data: o.righe.map((r, i) => ({ data: o.data!, n: i, ...r, fileId })) });
    },
  };
}
