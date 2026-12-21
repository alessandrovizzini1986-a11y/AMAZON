package it.fleetdsp.giro;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.DialogInterface;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.graphics.Typeface;
import android.net.Uri;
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
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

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

    @Override
    protected void onCreate(Bundle stato) {
        super.onCreate(stato);
        codice = leggi("giro.js");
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
        ricarica.setContentDescription("Ricarica la pagina di Amazon");
        ricarica.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) {
                if (sito != null || amazon == null) return;
                avviso = null;
                if (amazon.getUrl() == null) amazon.loadUrl(Costanti.PORTALE); else amazon.reload();
                aggiornaGuida();
            }
        });
        barra.addView(ricarica, new LinearLayout.LayoutParams(dp(52), dp(44)));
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

    private boolean dentroAmazon() {
        return amazon != null && sulPortale(amazon.getUrl());
    }

    /**
     * La riga in alto e il pulsante del giro, dal punto in cui si è davvero. Il pulsante è acceso solo dentro il portale
     * e senza un giro aperto: prima del passo 1 non si può andare avanti.
     */
    private void aggiornaGuida() {
        boolean dentro = dentroAmazon();
        boolean puo = dentro && sito == null;
        vai.setEnabled(puo);
        vai.setAlpha(puo ? 1f : 0.45f);
        if (sito != null) { guida.setVisibility(View.GONE); return; }
        guida.setVisibility(View.VISIBLE);
        if (avviso != null) { guida.setBackgroundColor(GIALLO); guida.setText(avviso); return; }
        if (!dentro) {
            guida.setBackgroundColor(GIALLO);
            guida.setText("Passo 1 di 3 \u00b7 Entra in Amazon qui sotto, come sempre. Appena sei dentro si va avanti da soli.");
        } else if (oggi().equals(giornoFatto)) {
            guida.setBackgroundColor(VERDE);
            guida.setText("\u2713 Giro di oggi fatto. Puoi chiudere l'app.");
        } else if (!partitoDaSolo) {
            guida.setBackgroundColor(AZZURRO);
            guida.setText("Passo 1 fatto \u2713 \u00b7 Sei dentro Amazon: il giro parte tra un attimo\u2026");
        } else {
            guida.setBackgroundColor(AZZURRO);
            guida.setText("Sei dentro Amazon. Tocca \u00ab\u25b6 Fai il giro\u00bb per partire.");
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
        if (chiuso && percorso.startsWith("/giro-portale") && ancora.length() == 0) return;
        if (percorso.startsWith("/login")) statoSito = SITO_ACCESSO;
        else if (!percorso.startsWith("/giro-portale")) return;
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
            testoGiro.setText(niente ? "\u2713 Niente di nuovo dall'ultimo giro. Tocca Chiudi." : "\u2713 Fatto: giro finito. Tocca Chiudi.");
            giornoFatto = oggi();
        } else {
            barraGiro.setBackgroundColor(BARRA_FERMO);
            testoGiro.setText("Il giro si \u00e8 fermato: leggi sotto perch\u00e9, poi tocca Chiudi.");
        }
    }

    /** Esegue sulla pagina di Amazon il codice del giro: lo stesso del preferito, che apre la finestra del sito. */
    private void faiIlGiro() {
        if (sito != null || !dentroAmazon()) { aggiornaGuida(); return; }
        if (codice.length() == 0) {
            avviso = "L'app \u00e8 rovinata: scaricala di nuovo dal sito.";
            aggiornaGuida();
            return;
        }
        aspettoGiro = true;
        guasti = 0;
        avviso = null;
        amazon.evaluateJavascript(codice, null);
        mano.postDelayed(new Runnable() {
            @Override public void run() {
                if (!aspettoGiro) return;
                aspettoGiro = false;
                avviso = "Il giro non \u00e8 partito. Tocca \u21bb per ricaricare la pagina di Amazon, poi \u00ab\u25b6 Fai il giro\u00bb.";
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
                chiudiSito();
                if (amazon != null) { corpo.removeView(amazon); amazon.destroy(); }
                creaAmazon();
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
                    if (n != caricamenti || partitoDaSolo || isFinishing() || sito != null || !dentroAmazon()) return;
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
            provvisoria.setWebViewClient(new WebViewClient() {
                @Override
                public boolean shouldOverrideUrlLoading(WebView w, WebResourceRequest r) {
                    if ("https".equals(r.getUrl().getScheme()) && amazon != null) amazon.loadUrl(r.getUrl().toString());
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
        if (amazon != null && amazon.canGoBack()) { amazon.goBack(); return; }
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
            avviso = null;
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
