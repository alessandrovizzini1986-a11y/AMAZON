import { NextResponse } from "next/server";
import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { getConfigStringArray } from "@/lib/config";
import { DOMANDE_AL_GIORNO, IMMAGINI, MAX_ALLEGATI_TOTALE, MAX_STORIA, MAX_TESTO_ALLEGATO, puoUsareAssistente } from "@/domain/assistente";
import { strumentiPer, strumentiTariffa, type Proposta } from "@/lib/assistente/strumenti";
import { ISTRUZIONI_TARIFFA } from "@/lib/assistente/tariffa";
import { ISTRUZIONI, contesto } from "@/lib/assistente/prompt";

// una domanda con qualche ricerca può durare più dei 10 secondi di default
export const maxDuration = 60;

/** Modello: Claude Opus 5.5; si può cambiare da Vercel con ASSISTENTE_MODELLO (claude-sonnet-5-5 o claude-haiku-5-5) senza toccare il codice. */
const MODELLI = ["claude-opus-5-5", "claude-sonnet-5-5", "claude-haiku-5-5"] as const;
const modello = (): (typeof MODELLI)[number] => MODELLI.find((m) => m === process.env.ASSISTENTE_MODELLO) ?? "claude-opus-5-5";

const allegato = z.discriminatedUnion("tipo", [
  z.object({ tipo: z.literal("pdf"), nome: z.string().min(1).max(200), dati: z.string().max(4_500_000) }),
  z.object({ tipo: z.literal("immagine"), nome: z.string().min(1).max(200), media: z.enum(IMMAGINI as [string, ...string[]]), dati: z.string().max(4_500_000) }),
  z.object({ tipo: z.literal("testo"), nome: z.string().min(1).max(200), dati: z.string().max(MAX_TESTO_ALLEGATO + 200) }),
]);
type Allegato = z.infer<typeof allegato>;
const corpo = z.object({
  messaggi: z.array(z.object({ ruolo: z.enum(["utente", "assistente"]), testo: z.string().min(1).max(4000), allegati: z.array(allegato).max(5).optional() })).min(1).max(MAX_STORIA),
  pagina: z.string().regex(/^\/[A-Za-z0-9/_-]*$/).max(200).nullable().optional(),
});

/** Un allegato come blocco per il modello: PDF e immagini li legge direttamente, i fogli arrivano già in testo. */
function blocco(a: Allegato): Anthropic.Beta.BetaContentBlockParam {
  if (a.tipo === "pdf") return { type: "document", source: { type: "base64", media_type: "application/pdf", data: a.dati }, title: a.nome };
  if (a.tipo === "immagine") return { type: "image", source: { type: "base64", media_type: a.media as "image/png" | "image/jpeg" | "image/webp" | "image/gif", data: a.dati } };
  return { type: "text", text: `File allegato "${a.nome}":\n${a.dati}` };
}

/** Inizio della giornata a Roma, per il tetto di domande al giorno. */
function inizioGiorno(): Date {
  const d = new Date();
  const roma = new Date(d.toLocaleString("en-US", { timeZone: "Europe/Rome" }));
  return new Date(d.getTime() - (roma.getHours() * 3600 + roma.getMinutes() * 60 + roma.getSeconds()) * 1000);
}

/** Una domanda all'assistente (Claude Opus 5.5, o il modello in ASSISTENTE_MODELLO): legge vademecum e dati con i permessi di chi chiede, non cambia niente. */
export async function POST(req: Request) {
  const user = await requireUser();
  // chi apre la proposta di tariffa GLS ha la chat solo su quella: altre istruzioni e altri strumenti, nessun altro dato del sito
  const soloTariffa = !puoUsareAssistente(user.role) && !!user.proposta;
  if (!puoUsareAssistente(user.role) && !soloTariffa) return NextResponse.json({ errore: "L'assistente non è disponibile per questo utente." }, { status: 403 });
  if (!process.env.ANTHROPIC_API_KEY) return NextResponse.json({ errore: "L'assistente non è ancora attivo: manca la chiave Anthropic nelle impostazioni del sito." }, { status: 503 });
  const parsed = corpo.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ errore: "Domanda non valida." }, { status: 400 });
  const { messaggi, pagina } = parsed.data;
  if (messaggi.at(-1)?.ruolo !== "utente") return NextResponse.json({ errore: "Domanda non valida." }, { status: 400 });
  const allegati = messaggi.flatMap((m) => m.allegati ?? []);
  // base64: 4 caratteri ogni 3 byte
  if (allegati.reduce((a, x) => a + (x.tipo === "testo" ? x.dati.length : (x.dati.length * 3) / 4), 0) > MAX_ALLEGATI_TOTALE * 1.05) return NextResponse.json({ errore: "Gli allegati sono troppo pesanti: al massimo 3 MB in tutto nella conversazione. Premi Nuova e allega meno file." }, { status: 413 });

  const oggi = await db.auditLog.count({ where: { userId: user.id, action: "assistente.domanda", createdAt: { gte: inizioGiorno() } } });
  if (oggi >= DOMANDE_AL_GIORNO) return NextResponse.json({ errore: `Hai fatto ${DOMANDE_AL_GIORNO} domande oggi: per stasera basta, riprova domani.` }, { status: 429 });

  const proposte: Proposta[] = [];
  // chi oltre al super admin può chiedere modifiche al sito (le sue richieste aspettano l'approvazione)
  const puoRichiedere = user.superAdmin || (await getConfigStringArray("richieste.utenti").catch(() => [] as string[])).includes(user.id);
  const client = new Anthropic();
  const inizio = Date.now(), mod = modello();
  let entrata = 0, uscita = 0, giri = 0;
  // Opus e Sonnet: se il filtro di sicurezza rifiuta per sbaglio una domanda, l'API la ripassa da sola al modello di riserva
  const conRiserva = mod !== "claude-haiku-5-5";
  const chiedi = async (riserva: boolean) => {
    const runner = client.beta.messages.toolRunner({
      model: mod,
      max_tokens: 8000,
      max_iterations: 6,
      output_config: { effort: "low" },
      ...(riserva ? { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" as const } : {}),
      system: [{ type: "text", text: soloTariffa ? ISTRUZIONI_TARIFFA : ISTRUZIONI, cache_control: { type: "ephemeral" } }, { type: "text", text: contesto(user, pagina ?? null) }],
      tools: soloTariffa ? strumentiTariffa(user, { pagina: pagina ?? null, allegati }) : strumentiPer(user, { pagina: pagina ?? null, allegati, proposte, puoRichiedere }),
      messages: messaggi.map((m) => (m.ruolo === "assistente" ? { role: "assistant" as const, content: m.testo } : { role: "user" as const, content: [...(m.allegati ?? []).map(blocco), { type: "text" as const, text: m.testo }] })),
    });
    let fine: Anthropic.Beta.BetaMessage | null = null;
    for await (const m of runner) { fine = m; giri++; entrata += m.usage.input_tokens + (m.usage.cache_read_input_tokens ?? 0) + (m.usage.cache_creation_input_tokens ?? 0); uscita += m.usage.output_tokens; }
    return fine;
  };
  try {
    let ultimo: Anthropic.Beta.BetaMessage | null;
    try { ultimo = await chiedi(conRiserva); }
    catch (e) {
      // se il modello di riserva non è accettato in questa richiesta, si riprova senza
      if (conRiserva && e instanceof Anthropic.BadRequestError) ultimo = await chiedi(false);
      else throw e;
    }
    await audit({ userId: user.id, action: "assistente.domanda", entity: "Assistente", meta: { modello: mod, pagina: pagina ?? null, giri, tokenEntrata: entrata, tokenUscita: uscita, ms: Date.now() - inizio } });
    if (!ultimo) return NextResponse.json({ errore: "Nessuna risposta: riprova." }, { status: 502 });
    if (ultimo.stop_reason === "refusal") return NextResponse.json({ risposta: "Su questo non posso aiutarti. Chiedimi pure del lavoro sul sito." });
    const testo = ultimo.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("\n").trim();
    if (!testo && !proposte.length) return NextResponse.json({ risposta: ultimo.stop_reason === "tool_use" ? "La domanda era troppo lunga da cercare: prova a dividerla in due." : "Non ho trovato una risposta: prova a riformulare." });
    return NextResponse.json({ risposta: testo || "Ho preparato la modifica: controlla e premi Conferma.", azioni: proposte });
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError) return NextResponse.json({ errore: "La chiave Anthropic non è valida: va controllata nelle impostazioni del sito." }, { status: 503 });
    if (e instanceof Anthropic.RateLimitError) return NextResponse.json({ errore: "L'assistente è occupato: riprova tra un minuto." }, { status: 429 });
    if (e instanceof Anthropic.APIError) return NextResponse.json({ errore: `L'assistente non risponde (errore ${e.status ?? "di rete"}): riprova tra poco.` }, { status: 502 });
    throw e;
  }
}
