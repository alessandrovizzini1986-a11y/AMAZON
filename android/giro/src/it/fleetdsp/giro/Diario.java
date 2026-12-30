package it.fleetdsp.giro;

import android.app.Activity;
import android.app.ActivityManager;
import android.app.ApplicationExitInfo;
import android.content.ContentValues;
import android.content.Context;
import android.content.pm.PackageInfo;
import android.net.Uri;
import android.os.Build;
import android.os.Debug;
import android.os.Handler;
import android.os.Looper;
import android.provider.MediaStore;
import android.webkit.WebView;

import java.io.BufferedReader;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.io.PrintWriter;
import java.io.StringWriter;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

/**
 * Il diario dell'app (titolare 30/12/2026: «mettici un qualcosa di debug, che ti fa un md che ti posso caricare dal telefonino»).
 * Una riga per ogni cosa che succede, scritta subito su un file dell'app: se l'app si pianta o si chiude, il diario c'è ancora alla
 * riapertura. Resta sul telefono finché la persona non lo salva o lo condivide.
 *
 * Mai dentro: password, codici, SMS, token, cookie, quello che c'è nelle pagine. Di un indirizzo si scrivono sito e percorso, mai
 * quello che segue il punto interrogativo; il cancelletto solo per le pagine dei giri di Bettermile.
 */
final class Diario {
    private static final long MASSIMO = 400_000, TIENI = 200_000;
    private static File file;
    private static volatile boolean davanti;
    private static volatile long risposta;
    private static boolean sorveglia;

    private Diario() {}

    static synchronized void apri(Context c) {
        if (file != null) return;
        file = new File(c.getFilesDir(), "diario.txt");
        try {
            if (file.length() > MASSIMO) {
                byte[] b = tutto();
                FileOutputStream o = new FileOutputStream(file, false);
                o.write(b, b.length - (int) TIENI, (int) TIENI);
                o.close();
            }
        } catch (Exception e) { /* si riparte da quello che c'è */ }
        final Thread.UncaughtExceptionHandler prima = Thread.getDefaultUncaughtExceptionHandler();
        Thread.setDefaultUncaughtExceptionHandler(new Thread.UncaughtExceptionHandler() {
            @Override public void uncaughtException(Thread t, Throwable e) {
                StringWriter w = new StringWriter();
                e.printStackTrace(new PrintWriter(w));
                scrivi("ERRORE DELL'APP (" + t.getName() + ")\n" + taglia(w.toString(), 4000));
                if (prima != null) prima.uncaughtException(t, e);
            }
        });
        scrivi("======== app aperta, versione " + versione(c) + " ========");
    }

    static synchronized void scrivi(String riga) {
        if (file == null) return;
        try {
            FileOutputStream o = new FileOutputStream(file, true);
            o.write((new SimpleDateFormat("dd/MM HH:mm:ss.SSS", Locale.ITALY).format(new Date()) + "  " + riga + "\n").getBytes("UTF-8"));
            o.close();
        } catch (Exception e) { /* il diario non deve mai fermare l'app */ }
    }

    private static byte[] tutto() throws Exception {
        InputStream in = new FileInputStream(file);
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        byte[] pezzo = new byte[8192];
        int n;
        while ((n = in.read(pezzo)) > 0) out.write(pezzo, 0, n);
        in.close();
        return out.toByteArray();
    }

    private static String taglia(String s, int n) { return s == null ? "" : s.length() > n ? s.substring(0, n) + "\u2026" : s; }

    /** Sito e percorso, niente altro. */
    static String dove(String indirizzo) {
        if (indirizzo == null) return "nessuna pagina";
        Uri u = Uri.parse(indirizzo);
        String f = u.getFragment(), h = String.valueOf(u.getHost());
        boolean dice = f != null && (f.startsWith("/subcontractor/") || (h.equals(Costanti.HOST_SITO) && f.matches("[a-z]{1,12}")));
        return taglia(h + (u.getPath() == null ? "" : u.getPath()) + (dice ? "#" + f : ""), 160);
    }

    static String memoria(Context c) {
        ActivityManager.MemoryInfo m = new ActivityManager.MemoryInfo();
        ((ActivityManager) c.getSystemService(Context.ACTIVITY_SERVICE)).getMemoryInfo(m);
        return "memoria libera " + (m.availMem >> 20) + " MB su " + (m.totalMem >> 20) + (m.lowMemory ? " (POCA)" : "") + ", app " + (Debug.getPss() >> 10) + " MB";
    }

    static void inPrimoPiano(boolean x) { davanti = x; risposta = System.currentTimeMillis(); }

    /** Un filo a parte bussa ogni due secondi: se la schermata non risponde da cinque scrive dov'è ferma, e ogni mezzo minuto la memoria. */
    static synchronized void sorveglia(final Context c) {
        if (sorveglia) return;
        sorveglia = true;
        final Handler mano = new Handler(Looper.getMainLooper());
        Thread t = new Thread("diario") {
            @Override public void run() {
                boolean ferma = false;
                long daQuando = 0;
                for (int n = 0; ; n++) {
                    final long busso = System.currentTimeMillis();
                    mano.post(new Runnable() { @Override public void run() { risposta = System.currentTimeMillis(); } });
                    try { Thread.sleep(2000); } catch (InterruptedException e) { return; }
                    long adesso = System.currentTimeMillis();
                    // il telefono ha messo in pausa l'app: non è un blocco
                    if (!davanti || adesso - busso > 10000) { ferma = false; risposta = adesso; continue; }
                    if (!ferma && adesso - risposta > 5000) {
                        ferma = true;
                        daQuando = risposta;
                        StringBuilder s = new StringBuilder("SCHERMATA BLOCCATA da " + (adesso - risposta) / 1000 + " secondi. Ferma qui:");
                        StackTraceElement[] pila = Looper.getMainLooper().getThread().getStackTrace();
                        for (int i = 0; i < pila.length && i < 40; i++) s.append("\n    ").append(pila[i]);
                        scrivi(s.toString());
                    } else if (ferma && adesso - risposta < 3000) {
                        ferma = false;
                        scrivi("schermata di nuovo viva dopo " + (risposta - daQuando) / 1000 + " secondi");
                    }
                    if (n % 15 == 0) scrivi(memoria(c));
                }
            }
        };
        t.setDaemon(true);
        t.start();
    }

    private static String versione(Context c) {
        try { return c.getPackageManager().getPackageInfo(c.getPackageName(), 0).versionName; } catch (Exception e) { return "?"; }
    }

    /** Il documento da mandare: telefono, chiusure ricordate da Android, com'è adesso, diario. */
    static String md(Activity a, String adesso) {
        StringBuilder s = new StringBuilder("# Diario di FleetDSP Giro\n\n");
        s.append("- Creato: ").append(new SimpleDateFormat("dd/MM/yyyy HH:mm:ss", Locale.ITALY).format(new Date())).append("\n");
        s.append("- App: versione ").append(versione(a)).append(" (").append(a.getPackageName()).append(")\n");
        s.append("- Telefono: ").append(Build.MANUFACTURER).append(" ").append(Build.MODEL).append(", Android ").append(Build.VERSION.RELEASE).append("\n");
        if (Build.VERSION.SDK_INT >= 26) {
            PackageInfo w = WebView.getCurrentWebViewPackage();
            s.append("- Motore delle pagine: ").append(w == null ? "?" : w.packageName + " " + w.versionName).append("\n");
        }
        s.append("- Adesso: ").append(memoria(a)).append("\n\n## Com'\u00e8 l'app adesso\n\n").append(adesso);
        s.append("\n## Le ultime chiusure, secondo Android\n\n").append(chiusure(a));
        s.append("\n## Che cosa \u00e8 successo\n\n```\n");
        try { s.append(new String(tutto(), "UTF-8").replace("```", "'''")); } catch (Exception e) { s.append("diario non leggibile: ").append(e); }
        return s.append("```\n").toString();
    }

    private static String chiusure(Context c) {
        if (Build.VERSION.SDK_INT < 30) return "Questo Android non le ricorda.\n";
        StringBuilder s = new StringBuilder();
        try {
            for (ApplicationExitInfo x : ((ActivityManager) c.getSystemService(Context.ACTIVITY_SERVICE)).getHistoricalProcessExitReasons(null, 0, 8)) {
                s.append("- ").append(new SimpleDateFormat("dd/MM HH:mm:ss", Locale.ITALY).format(new Date(x.getTimestamp()))).append(": motivo ").append(x.getReason())
                    .append(", stato ").append(x.getStatus()).append(", importanza ").append(x.getImportance()).append(", memoria ").append(x.getPss() >> 10).append(" MB. ")
                    .append(taglia(x.getDescription(), 300)).append("\n");
                if (x.getReason() == ApplicationExitInfo.REASON_ANR) s.append(pilaAnr(x));
            }
        } catch (Exception e) { s.append("non leggibili: ").append(e).append("\n"); }
        return s.length() == 0 ? "Nessuna.\n" : s.toString();
    }

    /** Di un blocco Android tiene la fotografia di tutti i fili: qui basta il principale. */
    private static String pilaAnr(ApplicationExitInfo x) throws Exception {
        if (Build.VERSION.SDK_INT < 30) return "";
        InputStream in = x.getTraceInputStream();
        if (in == null) return "";
        BufferedReader r = new BufferedReader(new InputStreamReader(in, "UTF-8"));
        StringBuilder s = new StringBuilder("\n```\n");
        boolean dentro = false;
        int n = 0;
        for (String l = r.readLine(); l != null && n < 60; l = r.readLine()) {
            if (l.startsWith("\"main\"")) dentro = true;
            else if (dentro && l.isEmpty()) break;
            if (dentro) { s.append(taglia(l, 200)).append("\n"); n++; }
        }
        r.close();
        return s.append("```\n").toString();
    }

    /** Lo mette nei Download del telefono (da Android 10, senza permessi). Null = non si può. */
    static Uri salva(Context c, String nome, String testo) throws Exception {
        if (Build.VERSION.SDK_INT < 29) return null;
        ContentValues v = new ContentValues();
        v.put(MediaStore.MediaColumns.DISPLAY_NAME, nome);
        v.put(MediaStore.MediaColumns.MIME_TYPE, "text/markdown");
        v.put(MediaStore.MediaColumns.RELATIVE_PATH, "Download");
        Uri u = c.getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, v);
        if (u == null) return null;
        OutputStream o = c.getContentResolver().openOutputStream(u);
        if (o == null) return null;
        o.write(testo.getBytes("UTF-8"));
        o.close();
        return u;
    }
}
