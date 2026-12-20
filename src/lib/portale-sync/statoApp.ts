import "server-only";
import { db } from "@/lib/db";

/** A che punto è una persona con l'app Android del giro: i tre fatti che il sito vede da sé (registro delle azioni). */
export type StatoApp = { scaricata: string | null; aperta: string | null; giro: string | null };

const quando = (d: Date | null | undefined) => (d ? d.toLocaleString("it-IT", { dateStyle: "short", timeStyle: "short", timeZone: "Europe/Rome" }) : null);

export async function statoApp(userId: string): Promise<StatoApp> {
  const righe = await db.auditLog.groupBy({
    by: ["action"], where: { userId, action: { in: ["app.android.scaricata", "app.android.aperta", "app.android.giro"] } }, _max: { createdAt: true },
  });
  const di = (a: string) => quando(righe.find((r) => r.action === a)?._max.createdAt);
  return { scaricata: di("app.android.scaricata"), aperta: di("app.android.aperta"), giro: di("app.android.giro") };
}
