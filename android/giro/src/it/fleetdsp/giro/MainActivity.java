package it.fleetdsp.giro;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.BroadcastReceiver;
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
import android.webkit.CookieManager;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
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
 * Dalla versione 3 (titolare 30/12/2026) i giri sono due, in fila: Amazon e poi Q8. Per Q8 si entra da www.q8.it, che manda un
 * codice via SMS: Android mostra quel solo messaggio e chiede «Consenti» (SMS User Consent), l'app scrive il codice nella sua
 * casella e basta. Nessun permesso sugli SMS; il codice non si salva, non va al sito e non finisce in nessun registro.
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
    private String giornoFattoQ8 = "";
    private Button cambia;
    private long ultimoAscolto;
    private static final int CONSENSO_SMS = 77;
    /** Android ascolta un messaggio per cinque minuti: si riparte un po' prima. */
    private static final long ASCOLTO = 285000L;

    @Override
    protected void onCreate(Bundle stato) {
        super.onCreate(stato);
        codice = leggi("giro.js");
        codiceQ8 = leggi("giroQ8.js");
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
        barra.addView(scritta("FleetDSP Giro", 17, true), new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        Button ricarica = bottone("\u21bb");
        ricarica.setContentDescription("Ricarica la pagina");
        ricarica.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) {
                if (sito != null || attiva() == null) return;
                avviso = null;
                if (faseQ8) q8.loadUrl(Costanti.Q8);
                else if (amazon.getUrl() == null) amazon.loadUrl(Costanti.PORTALE); else amazon.reload();
                aggiornaGuida();
            }
        });
        barra.addView(ricarica, new LinearLayout.LayoutParams(dp(52), dp(44)));
        cambia = bottone("Q8 \u203a");
        cambia.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) { if (sito == null) passaA(!faseQ8); }
        });
        LinearLayout.LayoutParams pq = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, dp(44));
        pq.leftMargin = dp(6);
        barra.addView(cambia, pq);
        vai = bottone("\u25b6 Fai il giro");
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
        aggiornaGuida();
        amazon.loadUrl(Costanti.PORTALE);
    }

    /** La pagina di Amazon: sta sotto a tutto, sempre accesa. */
    private void creaAmazon() {
        amazon = new WebView(this);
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
        imposta(q8);
        q8.getSettings().setSupportMultipleWindows(true);
        q8.getSettings().setJavaScriptCanOpenWindowsAutomatically(true);
        q8.setWebViewClient(new ClienteQ8());
        q8.setWebChromeClient(new FinestreAmazon());
        corpo.addView(q8, 1, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        q8Dentro = false;
        q8.loadUrl(Costanti.Q8);
    }

    private WebView attiva() { return faseQ8 ? q8 : amazon; }

    /** Da un portale all'altro. Quello che non serve resta nascosto, con il suo accesso. */
    private void passaA(boolean aQ8) {
        chiudiSito();
        avviso = null;
        aspettoGiro = false;
        faseQ8 = aQ8;
        if (aQ8 && q8 == null) creaQ8();
        if (q8 != null) q8.setVisibility(aQ8 ? View.VISIBLE : View.GONE);
        if (amazon != null) amazon.setVisibility(aQ8 ? View.GONE : View.VISIBLE);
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

    private boolean dentro() { return faseQ8 ? q8Dentro : dentroAmazon(); }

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
        cambia.setText(faseQ8 ? "\u2039 Amazon" : "Q8 \u203a");
        cambia.setEnabled(sito == null);
        cambia.setAlpha(sito == null ? 1f : 0.45f);
        vai.setEnabled(puo);
        vai.setAlpha(puo ? 1f : 0.45f);
        if (sito != null) { guida.setVisibility(View.GONE); return; }
        guida.setVisibility(View.VISIBLE);
        if (avviso != null) { guida.setBackgroundColor(GIALLO); guida.setText(avviso); return; }
        if (faseQ8) { guidaQ8(); return; }
        if (!dentro) {
            guida.setBackgroundColor(GIALLO);
            guida.setText("Prima Amazon, poi Q8 \u00b7 Passo 1 di 3 \u00b7 Entra in Amazon qui sotto, come sempre. Appena sei dentro si va avanti da soli.");
        } else if (oggi().equals(giornoFatto)) {
            guida.setBackgroundColor(VERDE);
            guida.setText(oggi().equals(giornoFattoQ8) ? "\u2713 Fatti tutti e due i giri di oggi. Puoi chiudere l'app." : "\u2713 Amazon fatto. Manca Q8: tocca \u00abQ8 \u203a\u00bb.");
        } else if (!partitoDaSolo) {
            guida.setBackgroundColor(AZZURRO);
            guida.setText("Passo 1 fatto \u2713 \u00b7 Sei dentro Amazon: il giro parte tra un attimo\u2026");
        } else {
            guida.setBackgroundColor(AZZURRO);
            guida.setText("Sei dentro Amazon. Tocca \u00ab\u25b6 Fai il giro\u00bb per partire.");
        }
    }

    private void guidaQ8() {
        if (!q8Dentro) {
            guida.setBackgroundColor(GIALLO);
            guida.setText("Q8 \u00b7 Entra qui sotto: tocca \u00abAccedi\u00bb e poi apri CartissimaQ8. Quando arriva l'SMS tocca \u00abConsenti\u00bb: il codice lo scrivo io.");
        } else if (oggi().equals(giornoFattoQ8)) {
            guida.setBackgroundColor(VERDE);
            guida.setText(oggi().equals(giornoFatto) ? "\u2713 Fatti tutti e due i giri di oggi. Puoi chiudere l'app." : "\u2713 Q8 fatto. Manca Amazon: tocca \u00ab\u2039 Amazon\u00bb.");
        } else {
            guida.setBackgroundColor(AZZURRO);
            guida.setText(q8PartitoDaSolo ? "Sei dentro Q8. Tocca \u00ab\u25b6 Fai il giro\u00bb per partire." : "Sei dentro Q8: il giro parte tra un attimo\u2026");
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
        if (statoSito == SITO_ACCESSO) {
            barraGiro.setBackgroundColor(BARRA_GIRO);
            testoGiro.setText("Passo 2 di 3 \u00b7 Entra nel sito con la tua email e la password");
        } else if (statoSito == SITO_GIRO) {
            barraGiro.setBackgroundColor(BARRA_GIRO);
            testoGiro.setText("Passo 3 di 3 \u00b7 Giro in corso: lascia l'app aperta");
        } else if (statoSito == SITO_FINE) {
            barraGiro.setBackgroundColor(BARRA_FATTO);
            if (faseQ8) giornoFattoQ8 = oggi(); else giornoFatto = oggi();
            boolean mancaQ8 = !faseQ8 && !oggi().equals(giornoFattoQ8);
            testoGiro.setText(mancaQ8 ? "\u2713 Amazon fatto. Adesso passo a Q8\u2026" : niente ? "\u2713 Niente di nuovo dall'ultimo giro. Tocca Chiudi." : "\u2713 Fatto: giro finito. Tocca Chiudi.");
            if (mancaQ8) {
                final WebView questa = sito;
                mano.postDelayed(new Runnable() {
                    @Override public void run() { if (sito != null && sito == questa && statoSito == SITO_FINE && !faseQ8) passaA(true); }
                }, 4000);
            }
        } else {
            barraGiro.setBackgroundColor(BARRA_FERMO);
            testoGiro.setText("Il giro si \u00e8 fermato: leggi sotto perch\u00e9, poi tocca Chiudi.");
        }
    }

    private static boolean diGiro(String percorso) { return percorso.startsWith("/giro-portale") || percorso.startsWith("/giro-q8"); }

    /** Esegue sulla pagina di Amazon il codice del giro: lo stesso del preferito, che apre la finestra del sito. */
    private void faiIlGiro() {
        if (sito != null || !dentro()) { aggiornaGuida(); return; }
        if (codice.length() == 0 || codiceQ8.length() == 0) {
            avviso = "L'app \u00e8 rovinata: scaricala di nuovo dal sito.";
            aggiornaGuida();
            return;
        }
        aspettoGiro = true;
        guasti = 0;
        avviso = null;
        if (faseQ8) q8.evaluateJavascript(codiceQ8, null); else amazon.evaluateJavascript(codice, null);
        mano.postDelayed(new Runnable() {
            @Override public void run() {
                if (!aspettoGiro) return;
                aspettoGiro = false;
                avviso = "Il giro non \u00e8 partito. Tocca \u21bb per ricaricare la pagina, poi \u00ab\u25b6 Fai il giro\u00bb.";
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
                if (amazon != null) { corpo.removeView(amazon); amazon.destroy(); }
                creaAmazon();
                faseQ8 = false;
                if (guasti >= 3) {
                    avviso = "La pagina continua a chiudersi per un errore del telefono. Tocca \u21bb per riprovare; se succede ancora, chiudi l'app e riaprila.";
                } else {
                    avviso = "La pagina si \u00e8 riaperta dopo un errore del telefono. Quando vedi il portale, tocca \u00ab\u25b6 Fai il giro\u00bb.";
                    amazon.loadUrl(Costanti.PORTALE);
                }
                aggiornaGuida();
            }
        });
    }

    private class ClienteAmazon extends WebViewClient {
        @Override
        public void onPageStarted(WebView v, String indirizzo, Bitmap icona) {
            caricamenti++;
        }

        @Override
        public void onPageFinished(WebView v, String indirizzo) {
            aggiornaGuida();
            if (partitoDaSolo || !sulPortale(indirizzo)) return;
            final int n = caricamenti;
            // un attimo di attesa: il portale, appena aperto, a volte cambia pagina da solo
            mano.postDelayed(new Runnable() {
                @Override public void run() {
                    if (n != caricamenti || partitoDaSolo || isFinishing() || sito != null || faseQ8 || !dentroAmazon()) return;
                    partitoDaSolo = true;
                    faiIlGiro();
                }
            }, 2500);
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
            guasto();
            return true;
        }
    }

    private class ClienteQ8 extends WebViewClient {
        @Override
        public void onPageStarted(WebView v, String indirizzo, Bitmap icona) {
            caricamenti++;
            q8Dentro = false;
            q8Rifiutato = false;
            avviso = null;
            aggiornaGuida();
        }

        @Override
        public void onReceivedHttpError(WebView v, WebResourceRequest r, WebResourceResponse risposta) {
            if (!r.isForMainFrame() || !Costanti.HOST_Q8.equals(r.getUrl().getHost())) return;
            int stato = risposta.getStatusCode();
            if (stato != 401 && stato != 403) return;
            q8Rifiutato = true;
            mano.post(new Runnable() {
                @Override public void run() { if (q8 != null) q8.loadUrl(Costanti.ACCESSO_Q8); }
            });
        }

        @Override
        public void onPageFinished(WebView v, String indirizzo) {
            String percorso = indirizzo == null || Uri.parse(indirizzo).getPath() == null ? "" : Uri.parse(indirizzo).getPath();
            q8Dentro = !q8Rifiutato && suHost(indirizzo, Costanti.HOST_Q8) && percorso.startsWith("/private/");
            aggiornaGuida();
            if (!q8Dentro) { ascoltaSms(); return; }
            if (q8PartitoDaSolo) return;
            final int n = caricamenti;
            mano.postDelayed(new Runnable() {
                @Override public void run() {
                    if (n != caricamenti || q8PartitoDaSolo || isFinishing() || sito != null || !faseQ8 || !q8Dentro) return;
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
            guasto();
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
                    guasto();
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
        caricamenti++;
        nuova.setWebViewClient(new ClienteQ8());
        nuova.setWebChromeClient(new FinestreAmazon());
        corpo.removeView(vecchia);
        corpo.addView(nuova, 1, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        mano.post(new Runnable() {
            @Override public void run() { vecchia.destroy(); }
        });
        aggiornaGuida();
    }

    private void apriSito() {
        sito = new WebView(this);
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
                guasto();
                return true;
            }
        });
        sito.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onCloseWindow(WebView w) {
                mano.post(new Runnable() {
                    @Override public void run() { chiudiSito(); }
                });
            }
        });
        statoSito = SITO_GIRO;
        niente = false;
        barraGiro.setBackgroundColor(BARRA_GIRO);
        testoGiro.setText("Apro la finestra del sito\u2026");
        pannello.addView(sito, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f));
        pannello.setVisibility(View.VISIBLE);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        aggiornaGuida();
    }

    private void chiudiSito() {
        if (sito == null) return;
        WebView w = sito;
        sito = null;
        pannello.removeView(w);
        w.destroy();
        pannello.setVisibility(View.GONE);
        getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        CookieManager.getInstance().flush();
        aggiornaGuida();
    }

    /** Chiudere a giro in corso chiede conferma; a giro finito, fermato o prima dell'accesso al sito si chiude e basta. */
    private void chiediChiusura() {
        if (sito == null) return;
        if (statoSito != SITO_GIRO) { chiudiSito(); return; }
        new AlertDialog.Builder(this)
            .setMessage("Chiudere il giro? Quello che \u00e8 gi\u00e0 stato letto \u00e8 salvato: il prossimo giro riparte da l\u00ec.")
            .setPositiveButton("Chiudi il giro", new DialogInterface.OnClickListener() {
                @Override public void onClick(DialogInterface d, int quale) { chiudiSito(); }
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
        // un giorno nuovo: la pagina di Amazon si ricarica e il giro riparte da solo
        String adesso = oggi();
        if (sito == null && amazon != null && giornoAperto.length() > 0 && !adesso.equals(giornoAperto)) {
            giornoAperto = adesso;
            partitoDaSolo = false;
            q8PartitoDaSolo = false;
            if (q8 != null) { corpo.removeView(q8); q8.destroy(); q8 = null; q8Dentro = false; }
            passaA(false);
            amazon.reload();
        }
        if (guida != null) aggiornaGuida();
    }

    @Override
    protected void onPause() {
        super.onPause();
        CookieManager.getInstance().flush();
    }

    @Override
    protected void onDestroy() {
        mano.removeCallbacksAndMessages(null);
        try { unregisterReceiver(ricevitore); } catch (RuntimeException e) { /* non registrato */ }
        if (q8 != null) { q8.destroy(); q8 = null; }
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
