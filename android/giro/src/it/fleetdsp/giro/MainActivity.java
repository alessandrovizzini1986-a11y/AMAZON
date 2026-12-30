package it.fleetdsp.giro;

import android.app.Activity;
import android.app.ActivityManager;
import android.app.AlertDialog;
import android.app.ApplicationExitInfo;
import android.content.BroadcastReceiver;
import android.content.ClipData;
import android.content.ComponentName;
import android.content.Context;
import android.content.DialogInterface;
import android.content.Intent;
import android.content.IntentFilter;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.graphics.Typeface;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.Message;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.webkit.ConsoleMessage;
import android.webkit.CookieManager;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewRenderProcess;
import android.webkit.WebViewRenderProcessClient;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;

import com.google.android.gms.auth.api.phone.SmsRetriever;
import com.google.android.gms.common.api.CommonStatusCodes;
import com.google.android.gms.common.api.Status;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * FleetDSP Giro: il giro del portale Amazon dal telefono, con un tocco.
 *
 * Una schermata sola. Sotto c'è la pagina di logistics.amazon.it, dove si entra come sempre (password e codici si
 * scrivono nella pagina di Amazon e restano nel telefono). Quando si è dentro, l'app esegue su quella pagina lo stesso
 * codice del preferito «FleetDSP – Giro portale» (sta dentro l'app, in assets/giro.js: il sito non lo può cambiare), che
 * apre la finestra del sito: l'app la mette sopra, nella stessa schermata. Le due pagine restano tutte e due in primo
 * piano, quindi il telefono non ne mette in pausa nessuna.
 *
 * Il percorso è guidato (titolare 20/12/2026: «il processo deve essere guidato, e non andare avanti se non eseguito»):
 * una riga in alto dice sempre a che passo si è e cosa fare; il passo dopo si apre solo quando quello prima è avvenuto
 * davvero (passo 1: si è dentro il portale; passo 2: si è entrati nel sito; passo 3: il giro; poi «Fatto»). Il pulsante
 * del giro è spento finché non si è dentro Amazon.
 *
 * I giri sono due. Ordine deciso dal titolare il 30/12/2026: prima i due accessi, uno dietro l'altro (Amazon, poi Q8, che si
 * scollega prima), poi da soli il giro di Q8 e quello di Amazon. Q8 si può saltare in qualunque momento. Se Q8 si ferma, il giro
 * di Amazon parte lo stesso e alla fine l'app dice com'è andata con tutti e due. Per Q8 si entra da www.q8.it, che manda un
 * codice via SMS: Android mostra quel solo messaggio e chiede «Consenti» (SMS User Consent), l'app scrive il codice nella sua
 * casella e basta. Nessun permesso sugli SMS; il codice non si salva, non va al sito e non finisce in nessun registro.
 *
 * Il terzo giro è quello di Bettermile (i giri di GLS, titolare 30/12/2026: «sempre saltabile»). L'accesso si fa dopo quello di
 * Amazon e di solito resta valido; il giro parte per ultimo. L'app sa di essere dentro perché la pagina comincia a chiedere i
 * suoi dati e il portale non li rifiuta: non legge la pagina né il token.
 *
 * L'app non legge password, cookie o contenuti: mostra due pagine e le fa parlare, come fa il browser del computer.
 * Come sta andando il giro lo capisce solo dall'indirizzo della finestra del sito (/login, /giro-portale, #fine, #fermato).
 */
public class MainActivity extends Activity {
    private static final int BLU = Color.parseColor("#0f2a5f");
    private static final int GIALLO = Color.parseColor("#fff3cd");
    private static final int AZZURRO = Color.parseColor("#dbeafe");
    private static final int VERDE = Color.parseColor("#d1fae5");
    private static final int BARRA_GIRO = Color.parseColor("#1d4ed8");
    private static final int BARRA_FATTO = Color.parseColor("#047857");
    private static final int BARRA_FERMO = Color.parseColor("#b45309");

    /** Dov'è la finestra del sito: da qui l'app sa a che passo si è, senza leggere la pagina. */
    private static final int SITO_ACCESSO = 1, SITO_GIRO = 2, SITO_FINE = 3, SITO_FERMATO = 4;

    private final Handler mano = new Handler(Looper.getMainLooper());
    private WebView amazon;
    private WebView sito;
    private FrameLayout corpo;
    private LinearLayout pannello;
    private LinearLayout barraGiro;
    private TextView guida;
    private TextView testoGiro;
    private Button vai;
    private String codice = "";
    /** Vero per pochi secondi dopo aver eseguito il codice del giro: la finestra che si apre in quel momento è quella del sito. */
    private boolean aspettoGiro;
    /** Il giro parte da solo una volta per giorno di apertura; poi c'è il pulsante. */
    private boolean partitoDaSolo;
    private String giornoAperto = "";
    private String giornoFatto = "";
    private int caricamenti;
    private int caricamentiQ8;
    private int statoSito;
    /** Il giro è finito senza niente di nuovo (ancora «niente»): la striscia lo dice. */
    private boolean niente;
    /** Quando il telefono chiude il motore delle pagine (poca memoria, errore): l'app riapre la pagina, ma non all'infinito. */
    private int guasti;
    private long ultimoGuasto;
    private boolean rimedio;
    private String avviso;

    /** La pagina di Q8: nasce quando tocca a lei. */
    private WebView q8;
    private boolean faseQ8;
    /** Dentro il portale di Q8: la pagina è sotto /private/ e il portale non ha risposto 403. */
    private boolean q8Dentro;
    private boolean q8Rifiutato;
    private boolean q8PartitoDaSolo;
    private String codiceQ8 = "";
    /** Com'è andata oggi con Q8. «Fatto» resta scritto sul telefono (solo la data): riaprendo l'app non lo richiede. */
    private static final int Q8_DA_FARE = 0, Q8_FATTO = 1, Q8_FERMATO = 2, Q8_SALTATO = 3;
    private int esitoQ8 = Q8_DA_FARE;
    private Button salta;
    /** Se il giro di Q8 non finisce entro questo tempo si passa ad Amazon: nessuno deve restare a guardare. */
    private static final long ATTESA_Q8 = 600000L;
    private Button cambia;

    /** I tre portali. */
    private static final int AMAZON = 0, PORTALE_Q8 = 1, BETTERMILE = 2;
    private WebView bm;
    private boolean faseBm;
    private boolean bmDentro;
    private boolean bmPartitoDaSolo;
    /** Oggi l'accesso a Bettermile c'è già stato: la pagina può essere stata chiusa, l'accesso resta. */
    private boolean bmAccesso;
    private String codiceBm = "";
    /** Bettermile si può rifare più volte al giorno (i numeri di oggi cambiano): l'esito non resta scritto sul telefono. */
    private int esitoBm = Q8_DA_FARE;
    private int caricamentiBm;
    private long ultimoAscolto;
    private static final int CONSENSO_SMS = 77;
    /** Android ascolta un messaggio per cinque minuti: si riparte un po' prima. */
    private static final long ASCOLTO = 285000L;

    @Override
    protected void onCreate(Bundle stato) {
        super.onCreate(stato);
        Diario.apri(getApplicationContext());
        Diario.sorveglia(getApplicationContext());
        codice = leggi("giro.js");
        codiceQ8 = leggi("giroQ8.js");
        codiceBm = leggi("giroBm.js");
        CookieManager.getInstance().setAcceptCookie(true);

        LinearLayout radice = new LinearLayout(this);
        radice.setOrientation(LinearLayout.VERTICAL);
        radice.setFitsSystemWindows(true);
        radice.setBackgroundColor(BLU);

        LinearLayout barra = new LinearLayout(this);
        barra.setOrientation(LinearLayout.HORIZONTAL);
        barra.setGravity(Gravity.CENTER_VERTICAL);
        barra.setBackgroundColor(BLU);
        barra.setPadding(dp(12), dp(6), dp(8), dp(6));
        // sempre in vista, anche a giro in corso: se qualcosa si pianta il diario si prende da qui
        Button problema = bottone("Problema?");
        problema.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) { mandaDiario(); }
        });
        barra.addView(problema, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, dp(44)));
        barra.addView(new View(this), new LinearLayout.LayoutParams(0, 1, 1f));
        Button ricarica = bottone("\u21bb");
        ricarica.setContentDescription("Ricarica la pagina");
        ricarica.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) {
                if (sito != null || attiva() == null) return;
                avviso = null;
                if (faseQ8) q8.loadUrl(Costanti.Q8);
                else if (faseBm) riapriBm();
                else if (amazon.getUrl() == null) amazon.loadUrl(Costanti.PORTALE); else amazon.reload();
                aggiornaGuida();
            }
        });
        barra.addView(ricarica, new LinearLayout.LayoutParams(dp(52), dp(44)));
        cambia = bottone("Cambia");
        cambia.setContentDescription("Vai a un altro portale");
        cambia.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) { if (sito == null) scegliPortale(); }
        });
        LinearLayout.LayoutParams pq = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, dp(44));
        pq.leftMargin = dp(6);
        barra.addView(cambia, pq);
        vai = bottone("\u25b6 Giro");
        vai.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) { faiIlGiro(); }
        });
        LinearLayout.LayoutParams pv = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, dp(44));
        pv.leftMargin = dp(6);
        barra.addView(vai, pv);
        radice.addView(barra, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));

        // la riga che guida: a che passo si è e cosa fare
        guida = new TextView(this);
        guida.setTextSize(TypedValue.COMPLEX_UNIT_SP, 14);
        guida.setTextColor(Color.parseColor("#1f2937"));
        guida.setPadding(dp(12), dp(8), dp(12), dp(8));
        radice.addView(guida, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));

        // saltare Q8: già fatto, o sito in manutenzione
        salta = bottone("");
        salta.setBackgroundColor(Color.parseColor("#e5e7eb"));
        salta.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) {
                if (sito != null) return;
                if (faseBm) { esitoBm = Q8_SALTATO; dopoBm(); return; }
                if (esitoQ8 == Q8_SALTATO) { riprendiQ8(); return; }
                esitoQ8 = Q8_SALTATO;
                dopoQ8();
            }
        });
        radice.addView(salta, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(46)));

        corpo = new FrameLayout(this);
        corpo.setBackgroundColor(Color.WHITE);
        creaAmazon();

        // la finestra del sito: sopra la pagina di Amazon, che resta accesa sotto
        pannello = new LinearLayout(this);
        pannello.setOrientation(LinearLayout.VERTICAL);
        pannello.setBackgroundColor(Color.WHITE);
        pannello.setClickable(true);
        pannello.setVisibility(View.GONE);
        barraGiro = new LinearLayout(this);
        barraGiro.setOrientation(LinearLayout.HORIZONTAL);
        barraGiro.setGravity(Gravity.CENTER_VERTICAL);
        barraGiro.setBackgroundColor(BARRA_GIRO);
        barraGiro.setPadding(dp(12), dp(6), dp(8), dp(6));
        testoGiro = scritta("", 14, true);
        barraGiro.addView(testoGiro, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        Button chiudi = bottone("Chiudi");
        chiudi.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) { chiediChiusura(); }
        });
        LinearLayout.LayoutParams pc = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, dp(44));
        pc.leftMargin = dp(8);
        barraGiro.addView(chiudi, pc);
        pannello.addView(barraGiro, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        corpo.addView(pannello, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));

        radice.addView(corpo, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f));
        setContentView(radice);

        registraRicevitore();
        giornoAperto = oggi();
        if (oggi().equals(getPreferences(MODE_PRIVATE).getString("q8", ""))) esitoQ8 = Q8_FATTO;
        aggiornaGuida();
        amazon.loadUrl(Costanti.PORTALE);
        diPercheSiEraChiusa();
    }

    private static String nomePortale(int p) { return p == PORTALE_Q8 ? "Q8" : p == BETTERMILE ? "Bettermile" : "Amazon"; }
    private int portale() { return faseBm ? BETTERMILE : faseQ8 ? PORTALE_Q8 : AMAZON; }

    /** Il diario in un file .md: nei Download, e da lì si condivide con chi si vuole. */
    private void mandaDiario() {
        Diario.scrivi("toccato \u00abProblema?\u00bb");
        String adesso = "- Portale: " + nomePortale(portale()) + ", dentro: " + (dentro() ? "s\u00ec" : "no") + "\n- Pagina: " + Diario.dove(attiva() == null ? null : attiva().getUrl())
            + "\n- Finestra del sito: " + (sito == null ? "chiusa" : Diario.dove(sito.getUrl()) + ", stato " + statoSito)
            + "\n- Scritto in alto: " + (sito == null ? guida.getText() : testoGiro.getText())
            + "\n- Esiti (0 da fare, 1 fatto, 2 fermato, 3 saltato): Q8 " + esitoQ8 + ", Bettermile " + esitoBm + ", Amazon fatto: " + (oggi().equals(giornoFatto) ? "s\u00ec" : "no")
            + "\n- Accesso a Bettermile gi\u00e0 visto: " + (bmAccesso ? "s\u00ec" : "no") + ", pagine rotte: " + guasti + "\n";
        final String testo = Diario.md(this, adesso), nome = "diario-giro-" + new SimpleDateFormat("yyyy-MM-dd-HHmm", Locale.ITALY).format(new Date()) + ".md";
        Uri dove = null;
        try { dove = Diario.salva(this, nome, testo); } catch (Exception e) { Diario.scrivi("diario non salvato nei Download: " + e); }
        final Uri u = dove;
        new AlertDialog.Builder(this).setTitle("Diario dell'app")
            .setMessage(u == null ? "Tocca \u00abCondividi\u00bb per mandarlo. Dentro non ci sono password n\u00e9 codici."
                : "\u00c8 nei Download del telefono: " + nome + ".\n\nCaricalo in chat, o tocca \u00abCondividi\u00bb. Dentro non ci sono password n\u00e9 codici.")
            .setPositiveButton("Condividi", new DialogInterface.OnClickListener() {
                @Override public void onClick(DialogInterface d, int quale) {
                    Intent i = new Intent(Intent.ACTION_SEND).setType(u == null ? "text/plain" : "text/markdown").putExtra(Intent.EXTRA_SUBJECT, nome);
                    if (u == null) i.putExtra(Intent.EXTRA_TEXT, testo.length() > 90000 ? testo.substring(0, 3000) + "\n[\u2026]\n" + testo.substring(testo.length() - 87000) : testo);
                    else { i.putExtra(Intent.EXTRA_STREAM, u).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION); i.setClipData(ClipData.newRawUri(nome, u)); }
                    try { startActivity(Intent.createChooser(i, "Manda il diario")); } catch (RuntimeException e) { Diario.scrivi("condivisione non riuscita: " + e); }
                }
            })
            .setNegativeButton("Chiudi", null).show();
    }

    /**
     * Se una pagina non risponde più (Android lo dice ogni cinque secondi) si scrive nel diario, e dopo mezzo minuto il motore delle
     * pagine si chiude: da lì `guasto` riapre tutto, invece di lasciare l'app piantata.
     */
    private void ascoltaMotore(WebView w, final String quale) {
        if (Build.VERSION.SDK_INT < 29) return;
        w.setWebViewRenderProcessClient(new WebViewRenderProcessClient() {
            private int volte;
            @Override public void onRenderProcessUnresponsive(WebView v, WebViewRenderProcess motore) {
                Diario.scrivi("PAGINA BLOCCATA: " + quale + " non risponde (" + (++volte) + ")");
                if (volte >= 6 && motore != null) { volte = 0; Diario.scrivi("chiudo il motore delle pagine e riapro"); motore.terminate(); }
            }
            @Override public void onRenderProcessResponsive(WebView v, WebViewRenderProcess motore) { if (volte > 0) Diario.scrivi(quale + " risponde di nuovo"); volte = 0; }
        });
    }

    private void motoreCaduto(String quale, RenderProcessGoneDetail d) {
        Diario.scrivi("MOTORE DELLE PAGINE CADUTO: " + quale + ", " + (d != null && d.didCrash() ? "errore" : "chiuso da Android o dall'app") + ". " + Diario.memoria(this));
        guasto();
    }

    /** Dalle pagine dei portali solo quanti errori e in che punto, mai il testo; dalla finestra del sito anche i passi del giro. */
    private void console(ConsoleMessage m, String quale, boolean delSito) {
        String s = m.message() == null ? "" : m.message();
        boolean errore = m.messageLevel() == ConsoleMessage.MessageLevel.ERROR;
        if (delSito && (errore || s.startsWith("[giro]"))) Diario.scrivi("sito: " + s.substring(0, Math.min(300, s.length())));
        else if (errore) Diario.scrivi(quale + ": un errore nella pagina, riga " + m.lineNumber());
    }

    /** La pagina di Amazon. */
    private void creaAmazon() {
        amazon = new WebView(this);
        ascoltaMotore(amazon, "Amazon");
        imposta(amazon);
        amazon.getSettings().setSupportMultipleWindows(true);
        amazon.getSettings().setJavaScriptCanOpenWindowsAutomatically(true);
        amazon.setWebViewClient(new ClienteAmazon());
        amazon.setWebChromeClient(new FinestreAmazon());
        corpo.addView(amazon, 0, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
    }

    /** La pagina di Q8. Senza accesso il portale risponde 403: allora si apre www.q8.it, dove si entra come sempre. */
    private void creaQ8() {
        q8 = new WebView(this);
        ascoltaMotore(q8, "Q8");
        imposta(q8);
        q8.getSettings().setSupportMultipleWindows(true);
        q8.getSettings().setJavaScriptCanOpenWindowsAutomatically(true);
        q8.setWebViewClient(new ClienteQ8());
        q8.setWebChromeClient(new FinestreAmazon());
        corpo.addView(q8, 0, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        q8Dentro = false;
        q8.loadUrl(Costanti.Q8);
    }

    /** L'elenco dei giri del giorno: più leggero della mappa in diretta, che il giro non usa più da quando legge dalle API. */
    private static String paginaBm() { return Costanti.BM + oggi().replace("-", ""); }

    /** La pagina di Bettermile. */
    private void creaBm() {
        bm = new WebView(this);
        ascoltaMotore(bm, "Bettermile");
        imposta(bm);
        bm.getSettings().setSupportMultipleWindows(true);
        bm.getSettings().setJavaScriptCanOpenWindowsAutomatically(true);
        bm.setWebViewClient(new ClienteBm());
        bm.setWebChromeClient(new FinestreAmazon());
        corpo.addView(bm, 0, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        bmDentro = false;
        bm.loadUrl(paginaBm());
    }

    /** Si riapre da capo: la pagina tiene in memoria le risposte già viste, e il giro ha bisogno che le richieda. */
    private void riapriBm() {
        bmDentro = false;
        if (bm.getUrl() == null) bm.loadUrl(paginaBm()); else bm.reload();
    }

    /**
     * Un portale per volta: quello da cui si esce si chiude davvero, il suo accesso resta nel telefono. Prima restavano aperti tutti
     * e tre, più la finestra del sito, e il 30/12/2026 l'app si è chiusa da sola appena partito il terzo giro.
     */
    private void tieniSolo(int portale) {
        if (portale != AMAZON && amazon != null) { corpo.removeView(amazon); amazon.destroy(); amazon = null; caricamenti++; }
        if (portale != PORTALE_Q8 && q8 != null) { corpo.removeView(q8); q8.destroy(); q8 = null; q8Dentro = false; caricamentiQ8++; }
        if (portale != BETTERMILE && bm != null) { corpo.removeView(bm); bm.destroy(); bm = null; bmDentro = false; caricamentiBm++; }
    }

    /** Se l'ultima volta l'app si è chiusa da sola, Android sa perché (dalla versione 11). Si dice una volta, e resta sul telefono. */
    private void diPercheSiEraChiusa() {
        if (Build.VERSION.SDK_INT < 30) return;
        try {
            long gia = getPreferences(MODE_PRIVATE).getLong("chiusura", 0);
            for (ApplicationExitInfo x : ((ActivityManager) getSystemService(ACTIVITY_SERVICE)).getHistoricalProcessExitReasons(null, 0, 10)) {
                if (x.getTimestamp() <= gia) return;
                int r = x.getReason();
                // spenta da Android mentre era in secondo piano: succede a tutte le app
                boolean davanti = x.getImportance() <= ActivityManager.RunningAppProcessInfo.IMPORTANCE_VISIBLE;
                String perche = r == ApplicationExitInfo.REASON_CRASH ? "errore dell'app"
                    : r == ApplicationExitInfo.REASON_CRASH_NATIVE ? "errore del motore delle pagine"
                    : r == ApplicationExitInfo.REASON_ANR ? "app bloccata"
                    : r == ApplicationExitInfo.REASON_LOW_MEMORY && davanti ? "memoria finita"
                    : r == ApplicationExitInfo.REASON_EXCESSIVE_RESOURCE_USAGE && davanti ? "troppe risorse usate"
                    : r == ApplicationExitInfo.REASON_SIGNALED && davanti ? "spenta dal telefono (segnale " + x.getStatus() + ")" : null;
                if (perche == null) continue;
                getPreferences(MODE_PRIVATE).edit().putLong("chiusura", x.getTimestamp()).apply();
                String nota = x.getDescription() == null ? "" : x.getDescription();
                new AlertDialog.Builder(this).setTitle("L'app si era chiusa da sola")
                    .setMessage(new SimpleDateFormat("d/M 'alle' HH:mm", Locale.ITALY).format(new Date(x.getTimestamp())) + ": " + perche + "."
                        + (nota.length() > 0 ? "\n" + nota.substring(0, Math.min(160, nota.length())) : "") + "\n\nTocca \u00abManda il diario\u00bb: serve a correggerla.")
                    .setPositiveButton("Manda il diario", new DialogInterface.OnClickListener() { @Override public void onClick(DialogInterface d, int quale) { mandaDiario(); } })
                    .setNegativeButton("Dopo", null).show();
                return;
            }
        } catch (RuntimeException e) { /* il telefono non lo dice: si va avanti */ }
    }

    private boolean serveBm() { return esitoBm == Q8_DA_FARE; }

    /** È il turno di Bettermile, per ultimo: il giro parte da solo appena si è dentro. */
    private void vaiABm() {
        boolean nuova = bm == null;
        esitoBm = Q8_DA_FARE;
        bmPartitoDaSolo = false;
        passaA(BETTERMILE);
        tieniAcceso();
        if (!nuova) riapriBm();
    }

    /** Dentro Bettermile. Prima dei giri è solo un accesso, e si passa a quello dopo; alla fine parte il giro. */
    private void avantiDaBm() {
        if (!faseBm || sito != null || isFinishing()) return;
        if (!partitoDaSolo) { dopoBm(); return; }
        if (bmPartitoDaSolo) return;
        bmPartitoDaSolo = true;
        faiIlGiro();
    }

    /** Accesso fatto o saltato: tocca a Q8, o al giro di Amazon. Se i giri sono già partiti non resta altro. */
    private void dopoBm() {
        if (partitoDaSolo) { passaA(AMAZON); return; }
        if (serveQ8()) { passaA(PORTALE_Q8); return; }
        passaA(AMAZON);
        avantiDaAmazon();
    }

    /** Tra un giro e l'altro lo schermo resta acceso, per due minuti al massimo. */
    private void tieniAcceso() {
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        mano.postDelayed(new Runnable() {
            @Override public void run() { if (sito == null) getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON); }
        }, 120000);
    }

    /** «Cambia»: si sceglie a mano il portale. Quello scelto si rifà, anche se era saltato. */
    private void scegliPortale() {
        new AlertDialog.Builder(this).setTitle("Dove vuoi andare?")
            .setItems(new String[] { "Amazon", "Q8", "Bettermile (GLS)" }, new DialogInterface.OnClickListener() {
                @Override public void onClick(DialogInterface d, int quale) {
                    if (sito != null) return;
                    if (quale == AMAZON) { passaA(AMAZON); avantiDaAmazon(); }
                    else if (quale == PORTALE_Q8) riprendiQ8();
                    // prima dei giri è l'accesso; dopo, il giro
                    else if (partitoDaSolo) vaiABm();
                    else { esitoBm = Q8_DA_FARE; passaA(BETTERMILE); if (bmDentro) avantiDaBm(); }
                }
            }).show();
    }

    /** Q8 si fa prima di Amazon, se oggi non è già fatto, saltato o fermato. */
    private boolean serveQ8() { return esitoQ8 == Q8_DA_FARE; }

    /** «Q8 ›» o «Rimetti Q8»: si torna a Q8, che riparte da solo appena si è dentro (se oggi è già fatto aspetta il pulsante). */
    private void riprendiQ8() {
        boolean rifai = esitoQ8 != Q8_FATTO;
        if (rifai) { esitoQ8 = Q8_DA_FARE; q8PartitoDaSolo = false; }
        boolean nuova = q8 == null;
        passaA(PORTALE_Q8);
        if (rifai && !nuova) q8.loadUrl(Costanti.Q8);
    }

    /** Q8 finito, fermato o saltato: se il giro di Amazon non è ancora partito tocca a lui, da solo. */
    private void dopoQ8() {
        if (partitoDaSolo) {
            if (serveBm()) vaiABm(); else if (sito == null) passaA(AMAZON);
            return;
        }
        // la pagina di Amazon si riapre: se nel frattempo l'accesso è scaduto lo si vede subito, e si entra di nuovo
        passaA(AMAZON);
        tieniAcceso();
        avantiDaAmazon();
    }

    /** Dentro Amazon: prima si entra anche in Bettermile e in Q8, se serve; altrimenti parte il giro. Un attimo di attesa, perché il portale appena aperto a volte cambia pagina da solo. */
    private void avantiDaAmazon() {
        if (partitoDaSolo || amazon == null || !dentroAmazon()) return;
        final int n = caricamenti;
        mano.postDelayed(new Runnable() {
            @Override public void run() {
                if (n != caricamenti || partitoDaSolo || isFinishing() || sito != null || faseQ8 || faseBm || !dentroAmazon()) return;
                if (serveBm() && !bmAccesso) { passaA(BETTERMILE); return; }
                if (serveQ8()) { passaA(PORTALE_Q8); return; }
                partitoDaSolo = true;
                faiIlGiro();
            }
        }, 2500);
    }

    private WebView attiva() { return faseBm ? bm : faseQ8 ? q8 : amazon; }

    /** Da un portale all'altro: resta aperto solo quello che serve. */
    private void passaA(int portale) {
        Diario.scrivi("passo a " + nomePortale(portale) + " (ero su " + nomePortale(portale()) + ")");
        boolean aQ8 = portale == PORTALE_Q8, aBm = portale == BETTERMILE;
        chiudiSito();
        avviso = null;
        aspettoGiro = false;
        faseQ8 = aQ8;
        faseBm = aBm;
        tieniSolo(portale);
        if (aBm && bm == null) creaBm();
        if (aQ8 && q8 == null) creaQ8();
        if (portale == AMAZON && amazon == null) { creaAmazon(); amazon.loadUrl(Costanti.PORTALE); }
        if (aQ8 && !q8Dentro) ascoltaSms();
        aggiornaGuida();
    }

    /** Impostazioni comuni alle due pagine: niente accesso ai file del telefono, niente posizione. */
    private void imposta(WebView w) {
        WebSettings s = w.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setUseWideViewPort(true);
        s.setLoadWithOverviewMode(true);
        s.setBuiltInZoomControls(true);
        s.setDisplayZoomControls(false);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setGeolocationEnabled(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
    }

    private static boolean sulPortale(String indirizzo) {
        if (indirizzo == null) return false;
        Uri u = Uri.parse(indirizzo);
        String percorso = u.getPath() == null ? "" : u.getPath();
        return "https".equals(u.getScheme()) && Costanti.HOST_PORTALE.equals(u.getHost()) && !percorso.contains("/ap/") && !percorso.contains("signin");
    }

    private static boolean suHost(String indirizzo, String host) {
        if (indirizzo == null) return false;
        Uri u = Uri.parse(indirizzo);
        return "https".equals(u.getScheme()) && host.equals(u.getHost());
    }

    private boolean dentro() { return faseBm ? bmDentro : faseQ8 ? q8Dentro : dentroAmazon(); }

    private boolean dentroAmazon() {
        return amazon != null && sulPortale(amazon.getUrl());
    }

    /**
     * La riga in alto e il pulsante del giro, dal punto in cui si è davvero. Il pulsante è acceso solo dentro il portale
     * e senza un giro aperto: prima del passo 1 non si può andare avanti.
     */
    private void aggiornaGuida() {
        boolean dentro = dentro();
        boolean puo = dentro && sito == null;
        cambia.setEnabled(sito == null);
        cambia.setAlpha(sito == null ? 1f : 0.45f);
        vai.setEnabled(puo);
        vai.setAlpha(puo ? 1f : 0.45f);
        boolean amazonFatto = oggi().equals(giornoFatto);
        boolean siPuoSaltare = serveQ8() && (faseQ8 || !partitoDaSolo);
        boolean siPuoRimettere = esitoQ8 == Q8_SALTATO && !partitoDaSolo;
        if (faseBm) { siPuoSaltare = serveBm(); siPuoRimettere = false; }
        salta.setText(faseBm ? "Salta Bettermile oggi" : siPuoRimettere ? "Rimetti anche Q8" : "Salta Q8 oggi");
        salta.setVisibility(sito == null && (siPuoSaltare || siPuoRimettere) ? View.VISIBLE : View.GONE);
        if (sito != null) { guida.setVisibility(View.GONE); return; }
        guida.setVisibility(View.VISIBLE);
        if (avviso != null) { guida.setBackgroundColor(GIALLO); guida.setText(avviso); return; }
        if (faseQ8) { guidaQ8(); return; }
        if (faseBm) { guidaBm(); return; }
        if (!dentro) {
            guida.setBackgroundColor(GIALLO);
            guida.setText(partitoDaSolo ? "Entra in Amazon qui sotto, come sempre."
                : serveQ8() ? "Primo accesso \u00b7 Entra in Amazon qui sotto, come sempre. Poi ti chiedo gli altri accessi, e da l\u00ec faccio tutto io."
                : daQ8() + "Entra in Amazon qui sotto, come sempre: il giro parte da solo.");
        } else if (amazonFatto) {
            guida.setBackgroundColor(esitoQ8 == Q8_FERMATO || esitoBm == Q8_FERMATO ? GIALLO : VERDE);
            guida.setText("\u2713 Amazon fatto. " + com("Q8", esitoQ8) + com("Bettermile", esitoBm) + (esitoQ8 == Q8_FATTO && esitoBm == Q8_FATTO ? "Puoi chiudere l'app." : "Per rifare un giro tocca \u00abCambia\u00bb."));
        } else if (!partitoDaSolo) {
            guida.setBackgroundColor(AZZURRO);
            guida.setText(serveQ8() || (serveBm() && !bmAccesso) ? "\u2713 Sei dentro Amazon. Adesso passo all'altro accesso\u2026" : daQ8() + "Il giro di Amazon parte tra un attimo\u2026");
        } else {
            guida.setBackgroundColor(AZZURRO);
            guida.setText("Sei dentro Amazon. Tocca \u00ab\u25b6 Giro\u00bb per partire.");
        }
    }

    /** Com'è andato un giro, in due parole. */
    private static String com(String nome, int esito) {
        return nome + (esito == Q8_FATTO ? " fatto. " : esito == Q8_SALTATO ? " saltato. " : esito == Q8_FERMATO ? " non \u00e8 finito. " : " da fare. ");
    }

    private void guidaBm() {
        if (!bmDentro) {
            guida.setBackgroundColor(GIALLO);
            guida.setText("Bettermile (GLS) \u00b7 Se ti chiede l'accesso, entra qui sotto come sempre. Se sei gi\u00e0 dentro, aspetta un attimo.");
        } else if (esitoBm == Q8_FATTO) {
            guida.setBackgroundColor(VERDE);
            guida.setText("\u2713 Bettermile fatto. Per aggiornarlo tocca \u00ab\u25b6 Giro\u00bb.");
        } else {
            guida.setBackgroundColor(AZZURRO);
            guida.setText(!partitoDaSolo ? "\u2713 Sei dentro Bettermile. Vado avanti\u2026" : bmPartitoDaSolo ? "Sei dentro Bettermile. Tocca \u00ab\u25b6 Giro\u00bb per partire." : "\u2713 Sei dentro Bettermile. Il giro parte tra un attimo\u2026");
        }
    }

    /** Com'è andata con Q8, davanti a quello che si dice di Amazon. */
    private String daQ8() {
        return esitoQ8 == Q8_FATTO ? "\u2713 Q8 \u00e8 gi\u00e0 fatto oggi. " : esitoQ8 == Q8_SALTATO ? "Q8 saltato. " : esitoQ8 == Q8_FERMATO ? "Q8 non \u00e8 finito. " : "";
    }

    private void guidaQ8() {
        boolean amazonFatto = oggi().equals(giornoFatto);
        if (!q8Dentro) {
            guida.setBackgroundColor(GIALLO);
            guida.setText((amazonFatto || partitoDaSolo ? "" : "Ultimo accesso \u00b7 ") + "Entra in Q8 qui sotto: tocca \u00abAccedi\u00bb e poi apri CartissimaQ8. Quando arriva l'SMS tocca \u00abConsenti\u00bb: il codice lo scrivo io.");
        } else if (esitoQ8 == Q8_FATTO) {
            guida.setBackgroundColor(VERDE);
            guida.setText(amazonFatto ? "\u2713 Q8 e Amazon fatti." : "\u2713 Q8 fatto. Manca Amazon: tocca \u00abCambia\u00bb.");
        } else {
            guida.setBackgroundColor(AZZURRO);
            guida.setText(q8PartitoDaSolo ? "Sei dentro Q8. Tocca \u00ab\u25b6 Giro\u00bb per partire." : "\u2713 Sei dentro Q8. Da qui faccio da solo: il giro parte tra un attimo\u2026");
        }
    }

    /** La barra sopra la finestra del sito: passo 2 (entrare nel sito), passo 3 (giro), fatto, fermato. */
    private void aggiornaSito(String indirizzo) {
        if (sito == null || indirizzo == null) return;
        Uri u = Uri.parse(indirizzo);
        String percorso = u.getPath() == null ? "" : u.getPath();
        String ancora = u.getFragment() == null ? "" : u.getFragment();
        // l'esito, una volta arrivato, resta: se la pagina poi toglie l'ancora dall'indirizzo il giro non torna «in corso»
        boolean chiuso = statoSito == SITO_FINE || statoSito == SITO_FERMATO;
        if (chiuso && diGiro(percorso) && ancora.length() == 0) return;
        if (percorso.startsWith("/login")) statoSito = SITO_ACCESSO;
        else if (!diGiro(percorso)) return;
        else if ("fine".equals(ancora)) { statoSito = SITO_FINE; niente = false; }
        else if ("niente".equals(ancora)) { statoSito = SITO_FINE; niente = true; }
        else if ("fermato".equals(ancora)) statoSito = SITO_FERMATO;
        else statoSito = SITO_GIRO;
        Diario.scrivi("finestra del sito: " + Diario.dove(indirizzo));
        if (statoSito == SITO_ACCESSO) {
            barraGiro.setBackgroundColor(BARRA_GIRO);
            testoGiro.setText("Ultimo accesso \u00b7 Entra nel sito con la tua email e la password");
        } else if (statoSito == SITO_GIRO) {
            barraGiro.setBackgroundColor(BARRA_GIRO);
            testoGiro.setText(faseBm ? "Giro di Bettermile in corso: lascia l'app aperta" : faseQ8 ? (partitoDaSolo ? "Giro di Q8 in corso: lascia l'app aperta" : "Giro di Q8 in corso, poi parte Amazon. Lascia l'app aperta") : "Giro di Amazon in corso: lascia l'app aperta");
        } else if (statoSito == SITO_FINE) {
            barraGiro.setBackgroundColor(BARRA_FATTO);
            if (faseQ8) {
                esitoQ8 = Q8_FATTO;
                getPreferences(MODE_PRIVATE).edit().putString("q8", oggi()).apply();
                testoGiro.setText(partitoDaSolo ? "\u2713 Q8 fatto. Tocca Chiudi." : "\u2713 Q8 fatto. Adesso parte Amazon\u2026");
            } else if (faseBm) {
                esitoBm = Q8_FATTO;
                boolean tutto = esitoQ8 != Q8_FERMATO && oggi().equals(giornoFatto);
                if (!tutto) barraGiro.setBackgroundColor(BARRA_FERMO);
                testoGiro.setText("\u2713 Fatto: giro di Bettermile finito." + (tutto ? "" : " Per\u00f2 " + (oggi().equals(giornoFatto) ? "" : "Amazon non \u00e8 finito. ") + (esitoQ8 == Q8_FERMATO ? "Q8 non \u00e8 finito." : "")) + " Tocca Chiudi.");
            } else {
                giornoFatto = oggi();
                if (esitoQ8 == Q8_FERMATO && !serveBm()) barraGiro.setBackgroundColor(BARRA_FERMO);
                testoGiro.setText(serveQ8() ? "\u2713 Amazon fatto. Adesso passo a Q8\u2026"
                    : serveBm() ? "\u2713 Amazon fatto. Adesso passo a Bettermile\u2026"
                    : esitoQ8 == Q8_FERMATO ? "\u2713 Amazon fatto, Q8 no. Tocca Chiudi per riprovare Q8."
                    : (niente ? "\u2713 Niente di nuovo dall'ultimo giro di Amazon." : "\u2713 Fatto: giro di Amazon finito.") + (esitoQ8 == Q8_FATTO ? " Q8 fatto." : esitoQ8 == Q8_SALTATO ? " Q8 saltato." : "") + " Tocca Chiudi.");
            }
            vaiAvanti(4000);
        } else {
            barraGiro.setBackgroundColor(BARRA_FERMO);
            if (faseQ8 && esitoQ8 != Q8_FATTO) esitoQ8 = Q8_FERMATO;
            if (faseBm) esitoBm = Q8_FERMATO;
            boolean poiAmazon = faseQ8 && !partitoDaSolo, poiBm = !faseBm && !poiAmazon && !(serveQ8() && !faseQ8) && serveBm();
            testoGiro.setText(poiBm ? "Il giro si \u00e8 fermato: leggi sotto perch\u00e9. Tra poco passo a Bettermile." : poiAmazon ? "Il giro di Q8 si \u00e8 fermato: leggi sotto perch\u00e9. Tra poco parte Amazon." : "Il giro si \u00e8 fermato: leggi sotto perch\u00e9, poi tocca Chiudi.");
            if (poiAmazon || poiBm) vaiAvanti(10000);
        }
    }

    /** A giro chiuso si passa da soli a quello che manca; se non manca niente la finestra resta, con «Chiudi». */
    private void vaiAvanti(long attesa) {
        final WebView questa = sito;
        mano.postDelayed(new Runnable() {
            @Override public void run() {
                if (sito == null || sito != questa) return;
                if (faseQ8 && !partitoDaSolo) dopoQ8();
                else if (faseBm) return;
                else if (!faseQ8 && serveQ8() && statoSito == SITO_FINE) riprendiQ8();
                else if (serveBm()) vaiABm();
            }
        }, attesa);
    }

    private static boolean diGiro(String percorso) { return percorso.startsWith("/giro-portale") || percorso.startsWith("/giro-q8") || percorso.startsWith("/giro-bettermile"); }

    /** Esegue sulla pagina di Amazon il codice del giro: lo stesso del preferito, che apre la finestra del sito. */
    private void faiIlGiro() {
        if (sito != null || !dentro()) { aggiornaGuida(); return; }
        if (codice.length() == 0 || codiceQ8.length() == 0 || codiceBm.length() == 0) {
            avviso = "L'app \u00e8 rovinata: scaricala di nuovo dal sito.";
            aggiornaGuida();
            return;
        }
        Diario.scrivi("parte il giro di " + nomePortale(portale()));
        aspettoGiro = true;
        guasti = 0;
        avviso = null;
        if (faseBm) bm.evaluateJavascript(codiceBm, null); else if (faseQ8) q8.evaluateJavascript(codiceQ8, null); else amazon.evaluateJavascript(codice, null);
        mano.postDelayed(new Runnable() {
            @Override public void run() {
                if (!aspettoGiro) return;
                aspettoGiro = false;
                Diario.scrivi("la finestra del sito non si \u00e8 aperta in 8 secondi");
                avviso = "Il giro non \u00e8 partito. Tocca \u21bb per ricaricare la pagina, poi \u00ab\u25b6 Giro\u00bb.";
                aggiornaGuida();
            }
        }, 8000);
    }

    /**
     * Il telefono ha chiuso il motore delle pagine (succede con poca memoria, o per un errore): senza questo l'app si
     * chiuderebbe. Le due pagine si buttano e quella di Amazon si riapre; il giro non riparte da solo (c'è il pulsante).
     * Al terzo guasto in un minuto l'app smette di riprovare e lo dice.
     */
    private void guasto() {
        if (rimedio) return;
        rimedio = true;
        mano.post(new Runnable() {
            @Override public void run() {
                rimedio = false;
                if (isFinishing() || corpo == null) return;
                long adesso = System.currentTimeMillis();
                guasti = adesso - ultimoGuasto < 60000 ? guasti + 1 : 1;
                ultimoGuasto = adesso;
                aspettoGiro = false;
                partitoDaSolo = true;
                q8PartitoDaSolo = true;
                chiudiSito();
                if (q8 != null) { corpo.removeView(q8); q8.destroy(); q8 = null; }
                if (bm != null) { corpo.removeView(bm); bm.destroy(); bm = null; bmDentro = false; }
                if (amazon != null) { corpo.removeView(amazon); amazon.destroy(); }
                creaAmazon();
                faseQ8 = false;
                faseBm = false;
                bmPartitoDaSolo = true;
                if (guasti >= 3) {
                    avviso = "La pagina continua a chiudersi per un errore del telefono. Tocca \u21bb per riprovare; se succede ancora, chiudi l'app e riaprila.";
                } else {
                    avviso = "La pagina si \u00e8 riaperta dopo un errore del telefono. Quando vedi il portale, tocca \u00ab\u25b6 Giro\u00bb.";
                    amazon.loadUrl(Costanti.PORTALE);
                }
                aggiornaGuida();
            }
        });
    }

    /** Un giro di Q8 che non finisce mai non deve tenere fermo quello di Amazon. */
    private void sorvegliaQ8() {
        if (!faseQ8 || partitoDaSolo) return;
        final WebView questa = sito;
        mano.postDelayed(new Runnable() {
            @Override public void run() {
                if (sito == null || sito != questa || statoSito != SITO_GIRO || partitoDaSolo) return;
                if (esitoQ8 != Q8_FATTO) esitoQ8 = Q8_FERMATO;
                dopoQ8();
            }
        }, ATTESA_Q8);
    }

    private class ClienteAmazon extends WebViewClient {
        @Override
        public void onPageStarted(WebView v, String indirizzo, Bitmap icona) {
            caricamenti++;
            Diario.scrivi("Amazon carica " + Diario.dove(indirizzo));
        }

        @Override
        public void onPageFinished(WebView v, String indirizzo) {
            Diario.scrivi("Amazon caricata " + Diario.dove(indirizzo));
            aggiornaGuida();
            if (!faseQ8 && !faseBm && sulPortale(indirizzo)) avantiDaAmazon();
        }

        @Override
        public void doUpdateVisitedHistory(WebView v, String indirizzo, boolean ricarica) {
            aggiornaGuida();
        }

        @Override
        public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
            // solo pagine https: niente collegamenti che aprono altre app
            return !"https".equals(r.getUrl().getScheme());
        }

        @Override
        public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) {
            motoreCaduto("Amazon", d);
            return true;
        }
    }

    private class ClienteQ8 extends WebViewClient {
        @Override
        public void onPageStarted(WebView v, String indirizzo, Bitmap icona) {
            caricamentiQ8++;
            Diario.scrivi("Q8 carica " + Diario.dove(indirizzo));
            q8Dentro = false;
            q8Rifiutato = false;
            avviso = null;
            aggiornaGuida();
        }

        @Override
        public void onReceivedHttpError(WebView v, WebResourceRequest r, WebResourceResponse risposta) {
            if (!r.isForMainFrame()) return;
            int stato = risposta.getStatusCode();
            Diario.scrivi("Q8 risponde " + stato);
            if (stato >= 500) { nonRisponde(); return; }
            if (!Costanti.HOST_Q8.equals(r.getUrl().getHost())) return;
            if (stato != 401 && stato != 403) return;
            q8Rifiutato = true;
            mano.post(new Runnable() {
                @Override public void run() { if (q8 != null) q8.loadUrl(Costanti.ACCESSO_Q8); }
            });
        }

        @Override
        public void onReceivedError(WebView v, WebResourceRequest r, WebResourceError errore) {
            if (r.isForMainFrame()) nonRisponde();
        }

        /** Sito di Q8 offline o in manutenzione: lo si dice, e «Salta Q8» è lì sotto. */
        private void nonRisponde() {
            q8Rifiutato = true;
            if (sito != null) return;
            avviso = "Il sito di Q8 non risponde. Tocca \u21bb per riprovare, oppure salta Q8 e faccio solo Amazon.";
            aggiornaGuida();
        }

        @Override
        public void onPageFinished(WebView v, String indirizzo) {
            String percorso = indirizzo == null || Uri.parse(indirizzo).getPath() == null ? "" : Uri.parse(indirizzo).getPath();
            q8Dentro = !q8Rifiutato && suHost(indirizzo, Costanti.HOST_Q8) && percorso.startsWith("/private/");
            aggiornaGuida();
            if (!q8Dentro) { ascoltaSms(); return; }
            if (q8PartitoDaSolo) return;
            final int n = caricamentiQ8;
            mano.postDelayed(new Runnable() {
                @Override public void run() {
                    if (n != caricamentiQ8 || q8PartitoDaSolo || isFinishing() || sito != null || !faseQ8 || !q8Dentro) return;
                    q8PartitoDaSolo = true;
                    faiIlGiro();
                }
            }, 2500);
        }

        @Override
        public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
            return !"https".equals(r.getUrl().getScheme());
        }

        @Override
        public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) {
            motoreCaduto("Q8", d);
            return true;
        }
    }

    /**
     * Bettermile è una pagina sola: l'indirizzo cambia solo dopo il cancelletto, e lo stesso indirizzo può mostrare i giri o la
     * richiesta di accesso. Si è dentro quando la pagina chiede i dati dei giri e il portale non li rifiuta. Di quelle richieste
     * si guarda solo a chi vanno: né il token né le risposte.
     */
    private class ClienteBm extends WebViewClient {
        private boolean chiesto;
        private boolean riportato;

        @Override
        public void onPageStarted(WebView v, String indirizzo, Bitmap icona) {
            caricamentiBm++;
            Diario.scrivi("Bettermile carica " + Diario.dove(indirizzo));
            chiesto = false;
            riportato = false;
            bmDentro = false;
            avviso = null;
            aggiornaGuida();
        }

        @Override
        public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
            Uri u = r.getUrl();
            if (Costanti.HOST_DATI_BM.equals(u.getHost()) && u.getPath() != null && u.getPath().startsWith("/api/")) {
                mano.post(new Runnable() {
                    @Override public void run() { chiede(); }
                });
            }
            return null; // la richiesta va avanti da sola
        }

        @Override
        public void onPageFinished(WebView v, String indirizzo) { Diario.scrivi("Bettermile caricata " + Diario.dove(indirizzo)); }

        @Override
        public void doUpdateVisitedHistory(WebView v, String indirizzo, boolean ricarica) { Diario.scrivi("Bettermile \u00e8 su " + Diario.dove(indirizzo)); }

        /** La pagina ha chiesto dei dati: se entro tre secondi il portale non dice di no, si è dentro. */
        private void chiede() {
            if (chiesto || bmDentro || bm == null) return;
            chiesto = true;
            Diario.scrivi("Bettermile chiede i dati dei giri");
            final int n = caricamentiBm;
            mano.postDelayed(new Runnable() {
                @Override public void run() {
                    if (n != caricamentiBm || !chiesto || bm == null || isFinishing()) return;
                    chiesto = false;
                    String dove = bm.getUrl() == null ? "" : bm.getUrl();
                    if (!suHost(dove, Uri.parse(Costanti.BM).getHost()) || dove.toLowerCase(Locale.ROOT).contains("login")) return;
                    // appena entrati il portale può aprire un'altra pagina: si va ai giri, una volta sola
                    if (!dove.contains("#/subcontractor/")) { if (!riportato) { riportato = true; bm.loadUrl(paginaBm()); } return; }
                    Diario.scrivi("dentro Bettermile");
                    bmDentro = true;
                    bmAccesso = true;
                    CookieManager.getInstance().flush();
                    aggiornaGuida();
                    avantiDaBm();
                }
            }, 3000);
        }

        @Override
        public void onReceivedHttpError(WebView v, WebResourceRequest r, WebResourceResponse risposta) {
            int stato = risposta.getStatusCode();
            if (r.isForMainFrame() && stato >= 500) { nonRisponde(); return; }
            if (!Costanti.HOST_DATI_BM.equals(r.getUrl().getHost()) || (stato != 401 && stato != 403)) return;
            Diario.scrivi("Bettermile rifiuta i dati: " + stato);
            chiesto = false;
            bmDentro = false;
            aggiornaGuida();
        }

        @Override
        public void onReceivedError(WebView v, WebResourceRequest r, WebResourceError errore) {
            if (r.isForMainFrame()) nonRisponde();
        }

        private void nonRisponde() {
            Diario.scrivi("Bettermile non risponde");
            if (sito != null) return;
            avviso = "Bettermile non risponde. Tocca \u21bb per riprovare, oppure saltalo qui sotto.";
            aggiornaGuida();
        }

        @Override
        public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
            return !"https".equals(r.getUrl().getScheme());
        }

        @Override
        public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) {
            motoreCaduto("Bettermile", d);
            return true;
        }
    }

    /** Il messaggio con il codice: Android avvisa l'app, poi è la persona che tocca «Consenti» su quel solo SMS. */
    private final BroadcastReceiver ricevitore = new BroadcastReceiver() {
        @Override
        @SuppressWarnings("deprecation")
        public void onReceive(Context c, Intent i) {
            if (!SmsRetriever.SMS_RETRIEVED_ACTION.equals(i.getAction()) || i.getExtras() == null) return;
            Object stato = i.getExtras().get(SmsRetriever.EXTRA_STATUS);
            ultimoAscolto = 0;
            if (!(stato instanceof Status) || ((Status) stato).getStatusCode() != CommonStatusCodes.SUCCESS || !faseQ8 || q8Dentro) return;
            Intent consenso = i.getExtras().getParcelable(SmsRetriever.EXTRA_CONSENT_INTENT);
            // si apre solo la finestra di Google, e senza prestarle permessi: un avviso finto non deve poter aprire altro
            ComponentName chi = consenso == null ? null : consenso.resolveActivity(getPackageManager());
            if (chi == null || !"com.google.android.gms".equals(chi.getPackageName())) return;
            if ((consenso.getFlags() & (Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION)) != 0) return;
            try { startActivityForResult(consenso, CONSENSO_SMS); } catch (RuntimeException e) { /* il codice si scrive a mano */ }
        }
    };

    private void registraRicevitore() {
        IntentFilter f = new IntentFilter(SmsRetriever.SMS_RETRIEVED_ACTION);
        if (Build.VERSION.SDK_INT >= 33) registerReceiver(ricevitore, f, SmsRetriever.SEND_PERMISSION, null, Context.RECEIVER_EXPORTED);
        else registerReceiver(ricevitore, f, SmsRetriever.SEND_PERMISSION, null);
    }

    /** Chiede ad Android di avvisare quando arriva un SMS con un codice. Senza i servizi di Google si scrive a mano. */
    private void ascoltaSms() {
        long adesso = System.currentTimeMillis();
        if (!faseQ8 || q8Dentro || adesso - ultimoAscolto < ASCOLTO) return;
        ultimoAscolto = adesso;
        try { SmsRetriever.getClient(this).startSmsUserConsent(null); } catch (RuntimeException e) { return; }
        mano.postDelayed(new Runnable() {
            @Override public void run() { ascoltaSms(); }
        }, ASCOLTO + 1000);
    }

    @Override
    protected void onActivityResult(int richiesta, int esito, Intent dati) {
        super.onActivityResult(richiesta, esito, dati);
        if (richiesta != CONSENSO_SMS) return;
        if (esito == RESULT_OK && dati != null) scriviCodice(codiceNelMessaggio(dati.getStringExtra(SmsRetriever.EXTRA_SMS_MESSAGE)));
        ascoltaSms();
    }

    /** Il codice di Q8 ha sei cifre. Null = nel messaggio non c'è. */
    static String codiceNelMessaggio(String messaggio) {
        Matcher m = Pattern.compile("(?<!\\d)\\d{6}(?!\\d)").matcher(messaggio == null ? "" : messaggio);
        return m.find() ? m.group() : null;
    }

    /** Scrive il codice solo su www.q8.it, solo nella sua casella e solo se è in vista. «Accedi» lo preme la persona. */
    private void scriviCodice(final String cifre) {
        if (cifre == null || !cifre.matches("[0-9]{6}") || q8 == null || !faseQ8) return;
        if (!suHost(q8.getUrl(), Uri.parse(Costanti.ACCESSO_Q8).getHost())) { avviso = "Il codice \u00e8 " + cifre + ": scrivilo nella casella."; aggiornaGuida(); return; }
        String js = "(function(){var e=document.getElementById('otp-code');if(!e||!e.offsetParent)return 'no';"
            + "Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(e,'" + cifre + "');"
            + "['input','change','keyup'].forEach(function(x){e.dispatchEvent(new Event(x,{bubbles:true}))});return 'ok'})()";
        q8.evaluateJavascript(js, new android.webkit.ValueCallback<String>() {
            @Override public void onReceiveValue(String r) {
                avviso = "\"ok\"".equals(r) ? "\u2713 Codice scritto. Adesso premi il pulsante per entrare." : "Il codice \u00e8 " + cifre + ": scrivilo nella casella.";
                aggiornaGuida();
            }
        });
    }

    private class FinestreAmazon extends WebChromeClient {
        @Override
        public boolean onConsoleMessage(ConsoleMessage m) { console(m, nomePortale(portale()), false); return true; }

        @Override
        public boolean onCreateWindow(WebView v, boolean dialogo, boolean gesto, Message risposta) {
            WebView.WebViewTransport trasporto = (WebView.WebViewTransport) risposta.obj;
            if (aspettoGiro && sito == null) {
                aspettoGiro = false;
                apriSito();
                trasporto.setWebView(sito);
                risposta.sendToTarget();
                return true;
            }
            // una finestra chiesta dal portale: si apre nella stessa pagina
            final WebView provvisoria = new WebView(MainActivity.this);
            final boolean daQ8 = faseQ8 && v == q8;
            if (daQ8) {
                imposta(provvisoria);
                provvisoria.getSettings().setSupportMultipleWindows(true);
                provvisoria.getSettings().setJavaScriptCanOpenWindowsAutomatically(true);
            }
            provvisoria.setWebViewClient(new WebViewClient() {
                // un modulo inviato in una finestra nuova (l'accesso di Q8 può farlo) non passa da shouldOverrideUrlLoading:
                // quella finestra diventa la pagina di Q8, altrimenti l'accesso andrebbe perso
                @Override
                public void onPageStarted(WebView w, String indirizzo, Bitmap icona) {
                    if (daQ8 && indirizzo != null && indirizzo.startsWith("https://")) prendiFinestraQ8(provvisoria);
                }

                @Override
                public boolean shouldOverrideUrlLoading(WebView w, WebResourceRequest r) {
                    if ("https".equals(r.getUrl().getScheme()) && attiva() != null) attiva().loadUrl(r.getUrl().toString());
                    mano.post(new Runnable() {
                        @Override public void run() { provvisoria.destroy(); }
                    });
                    return true;
                }

                @Override
                public boolean onRenderProcessGone(WebView w, RenderProcessGoneDetail d) {
                    motoreCaduto("una finestra del portale", d);
                    return true;
                }
            });
            trasporto.setWebView(provvisoria);
            risposta.sendToTarget();
            return true;
        }
    }

    private void prendiFinestraQ8(WebView nuova) {
        if (nuova == q8 || q8 == null || !faseQ8) return;
        final WebView vecchia = q8;
        q8 = nuova;
        q8Dentro = false;
        q8Rifiutato = false;
        caricamentiQ8++;
        nuova.setWebViewClient(new ClienteQ8());
        nuova.setWebChromeClient(new FinestreAmazon());
        corpo.removeView(vecchia);
        corpo.addView(nuova, 0, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        mano.post(new Runnable() {
            @Override public void run() { vecchia.destroy(); }
        });
        aggiornaGuida();
    }

    private void apriSito() {
        sito = new WebView(this);
        ascoltaMotore(sito, "il sito");
        Diario.scrivi("si apre la finestra del sito");
        imposta(sito);
        sito.getSettings().setSupportMultipleWindows(false);
        sito.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView w, WebResourceRequest r) {
                // la finestra del sito resta sul sito
                Uri u = r.getUrl();
                return !("https".equals(u.getScheme()) && Costanti.HOST_SITO.equals(u.getHost()));
            }

            @Override
            public void onPageStarted(WebView w, String indirizzo, Bitmap icona) {
                aggiornaSito(indirizzo);
            }

            @Override
            public void onPageFinished(WebView w, String indirizzo) {
                aggiornaSito(indirizzo);
            }

            @Override
            public void doUpdateVisitedHistory(WebView w, String indirizzo, boolean ricarica) {
                aggiornaSito(indirizzo);
            }

            @Override
            public boolean onRenderProcessGone(WebView w, RenderProcessGoneDetail d) {
                motoreCaduto("il sito", d);
                return true;
            }
        });
        sito.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onConsoleMessage(ConsoleMessage m) { console(m, "il sito", true); return true; }

            @Override
            public void onCloseWindow(WebView w) {
                mano.post(new Runnable() {
                    @Override public void run() { chiudiDaPersona(); }
                });
            }
        });
        statoSito = SITO_GIRO;
        niente = false;
        sorvegliaQ8();
        barraGiro.setBackgroundColor(BARRA_GIRO);
        testoGiro.setText("Apro la finestra del sito\u2026");
        pannello.addView(sito, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f));
        pannello.setVisibility(View.VISIBLE);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        aggiornaGuida();
    }

    private void chiudiSito() {
        if (sito == null) return;
        Diario.scrivi("si chiude la finestra del sito, stato " + statoSito);
        WebView w = sito;
        sito = null;
        pannello.removeView(w);
        w.destroy();
        pannello.setVisibility(View.GONE);
        getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        CookieManager.getInstance().flush();
        aggiornaGuida();
    }

    /** Finestra chiusa con «Chiudi»: dopo Q8 tocca ad Amazon, se non è ancora partito. */
    private void chiudiDaPersona() {
        if (sito == null) return;
        boolean eraQ8 = faseQ8;
        if (eraQ8 && esitoQ8 != Q8_FATTO) esitoQ8 = Q8_FERMATO;
        if (faseBm && esitoBm != Q8_FATTO) esitoBm = Q8_FERMATO;
        chiudiSito();
        if (faseBm) passaA(AMAZON);
        else if (eraQ8) dopoQ8();
        else if (statoSito == SITO_FINE && serveQ8()) riprendiQ8();
        else if (serveBm()) vaiABm();
    }

    /** Chiudere a giro in corso chiede conferma; a giro finito, fermato o prima dell'accesso al sito si chiude e basta. */
    private void chiediChiusura() {
        if (sito == null) return;
        if (statoSito != SITO_GIRO) { chiudiDaPersona(); return; }
        final WebView questa = sito;
        new AlertDialog.Builder(this)
            .setMessage((faseQ8 && !partitoDaSolo ? "Chiudere il giro di Q8 e passare ad Amazon? Quello" : "Chiudere il giro? Quello") + " che \u00e8 gi\u00e0 stato letto \u00e8 salvato: il prossimo giro riparte da l\u00ec.")
            .setPositiveButton("Chiudi il giro", new DialogInterface.OnClickListener() {
                @Override public void onClick(DialogInterface d, int quale) { if (sito == questa) chiudiDaPersona(); }
            })
            .setNegativeButton("Resta", null)
            .show();
    }

    @Override
    public void onBackPressed() {
        if (sito != null) { chiediChiusura(); return; }
        if (attiva() != null && attiva().canGoBack()) { attiva().goBack(); return; }
        super.onBackPressed();
    }

    @Override
    protected void onResume() {
        super.onResume();
        Diario.inPrimoPiano(true);
        Diario.scrivi("app davanti");
        // un giorno nuovo: la pagina di Amazon si ricarica e il giro riparte da solo
        String adesso = oggi();
        if (sito == null && corpo != null && giornoAperto.length() > 0 && !adesso.equals(giornoAperto)) {
            giornoAperto = adesso;
            partitoDaSolo = false;
            q8PartitoDaSolo = false;
            esitoQ8 = Q8_DA_FARE;
            esitoBm = Q8_DA_FARE;
            bmAccesso = false;
            boolean gia = amazon != null;
            passaA(AMAZON);
            if (gia) amazon.reload();
        }
        if (guida != null) aggiornaGuida();
    }

    @Override
    protected void onPause() {
        super.onPause();
        Diario.inPrimoPiano(false);
        Diario.scrivi("app in secondo piano");
        CookieManager.getInstance().flush();
    }

    @Override
    public void onTrimMemory(int livello) {
        super.onTrimMemory(livello);
        Diario.scrivi("Android chiede memoria, livello " + livello + ". " + Diario.memoria(this));
    }

    @Override
    protected void onDestroy() {
        Diario.scrivi("app chiusa");
        mano.removeCallbacksAndMessages(null);
        try { unregisterReceiver(ricevitore); } catch (RuntimeException e) { /* non registrato */ }
        if (q8 != null) { q8.destroy(); q8 = null; }
        if (bm != null) { bm.destroy(); bm = null; }
        if (sito != null) { sito.destroy(); sito = null; }
        if (amazon != null) { amazon.destroy(); amazon = null; }
        super.onDestroy();
    }

    private static String oggi() {
        return new SimpleDateFormat("yyyy-MM-dd", Locale.ITALY).format(new Date());
    }

    private int dp(int n) {
        return Math.round(TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, n, getResources().getDisplayMetrics()));
    }

    private TextView scritta(String testo, int sp, boolean grassetto) {
        TextView t = new TextView(this);
        t.setText(testo);
        t.setTextColor(Color.WHITE);
        t.setTextSize(TypedValue.COMPLEX_UNIT_SP, sp);
        if (grassetto) t.setTypeface(Typeface.DEFAULT_BOLD);
        return t;
    }

    private Button bottone(String testo) {
        Button b = new Button(this);
        b.setText(testo);
        b.setAllCaps(false);
        b.setTextSize(TypedValue.COMPLEX_UNIT_SP, 14);
        b.setTypeface(Typeface.DEFAULT_BOLD);
        b.setTextColor(BLU);
        b.setBackgroundColor(Color.WHITE);
        b.setPadding(dp(12), 0, dp(12), 0);
        b.setMinWidth(0);
        b.setMinimumWidth(0);
        b.setMinHeight(0);
        b.setMinimumHeight(0);
        return b;
    }

    private String leggi(String nome) {
        try {
            InputStream in = getAssets().open(nome);
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] pezzo = new byte[8192];
            int n;
            while ((n = in.read(pezzo)) > 0) out.write(pezzo, 0, n);
            in.close();
            return new String(out.toByteArray(), "UTF-8");
        } catch (Exception e) {
            return "";
        }
    }
}
