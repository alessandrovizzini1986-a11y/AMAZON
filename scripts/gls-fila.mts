// Le scritture dei file giornalieri di GLS da una sessione (Neon via HTTP: niente transazioni interattive).
// La usano carica-file-gls-neon.mts e rileggi-file-gls-neon.mts.
// le tabelle che `scrivi` può toccare: una in più va aggiunta qui, apposta
const TAB: Record<string, string> = { glsLogGiro: "GlsLogGiro", glsMezzoGiorno: "GlsMezzoGiorno", glsReportGiorno: "GlsReportGiorno", glsForecastGiorno: "GlsForecastGiorno", glsConsegneGiorno: "GlsConsegneGiorno", glsRitiriZona: "GlsRitiriZona", glsPannelloGiorno: "GlsPannelloGiorno" };
/** Al posto della transazione di Prisma: mette in fila le stesse cancellazioni e gli stessi inserimenti, da mandare insieme. */
export function filaGls(sql: any, q: any[]) {
  return new Proxy({}, { get: (_t, modello: string) => {
    const t = TAB[modello]; if (!t) throw new Error(`tabella non prevista: ${modello}`);
    return {
      deleteMany: async ({ where }: any) => {
        const voci = Object.entries(where); if (voci.length !== 1) throw new Error("cancellazione non prevista");
        const [col, v] = voci[0] as [string, any];
        q.push(v && typeof v === "object" ? sql.query(`delete from "${t}" where "${col}" = any($1)`, [v.in]) : sql.query(`delete from "${t}" where "${col}" = $1`, [v]));
      },
      createMany: async ({ data, skipDuplicates }: any) => {
        if (!data.length) return;
        const col = [...new Set(data.flatMap((r: any) => Object.keys(r)))].map((c) => `"${c}"`).join(",");
        q.push(sql.query(`insert into "${t}" (${col}) select ${col} from jsonb_populate_recordset(null::"${t}", $1::jsonb)${skipDuplicates ? " on conflict do nothing" : ""}`, [JSON.stringify(data)]));
      },
    };
  } }) as any;
}
