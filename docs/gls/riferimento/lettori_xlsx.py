# -*- coding: utf-8 -*-
"""
Lettori di riferimento dei file Excel GLS E3 usati dal controllo giornaliero.

    REPORT GIORNALIERO.xlsx      -> leggi_report_giornaliero   (giri, presenze, assenze, mezzi usciti, 9002)
    GLS_Log_Giornaliero.xlsx     -> leggi_log_giornaliero      (autista, targa, zona, orari E1/U1/E2/U2, km)
    GLS-Stato parco auto.xlsx    -> leggi_stato_parco          (targa -> tipo di mezzo)
    Forecast GLS (xlsx)          -> leggi_forecast_gls         (previsione volumi per giorno, riga della sede E3)

I file si riconoscono dal CONTENUTO (nomi dei fogli e intestazioni), mai dal nome: classifica_xlsx().
Ogni lettore si ferma con un errore chiaro se l'intestazione non e' quella attesa: meglio fermarsi che leggere la colonna sbagliata.
Serve solo openpyxl. Provato sui file veri del 23/12/2026.
"""
import datetime
import re
import warnings

import openpyxl

warnings.filterwarnings("ignore", category=UserWarning)

TIPI_MEZZO = ["FURGONE", "ELETTRICO", "CASSONATO", "SPONDA", "MOTRICE"]


class FormatoNonValido(ValueError):
    pass


def _apri(path):
    return openpyxl.load_workbook(path, read_only=True, data_only=True)


def _norm(v):
    return re.sub(r"\s+", " ", str(v)).strip().upper() if v is not None else ""


def _data(v):
    if isinstance(v, datetime.datetime):
        return v.date()
    if isinstance(v, datetime.date):
        return v
    return None


def _int(v):
    """Numero intero o None. Una cella vuota e' None (dato mancante), NON zero."""
    if v is None or v == "":
        return None
    if isinstance(v, bool):
        return None
    if isinstance(v, (int, float)):
        return int(round(v))
    s = str(v).strip().replace(".", "").replace(",", ".")
    try:
        return int(round(float(s)))
    except ValueError:
        return None


def _ora(v):
    """Ora come 'HH:MM' o None. Accetta time, datetime, frazione di giorno, testo '9:05' / '09.05'."""
    if v is None or v == "":
        return None
    if isinstance(v, datetime.datetime):
        v = v.time()
    if isinstance(v, datetime.time):
        return f"{v.hour:02d}:{v.minute:02d}"
    if isinstance(v, datetime.timedelta):
        m = int(round(v.total_seconds() / 60))
        return f"{m // 60:02d}:{m % 60:02d}" if 0 <= m < 1440 else None
    if isinstance(v, (int, float)) and 0 <= v < 1:
        m = int(round(v * 1440))
        return f"{m // 60:02d}:{m % 60:02d}"
    m = re.match(r"^\s*(\d{1,2})[:.](\d{2})", str(v))
    if m and int(m.group(1)) < 24 and int(m.group(2)) < 60:
        return f"{int(m.group(1)):02d}:{m.group(2)}"
    return None


# ------------------------------------------------------------------ riconoscimento
def classifica_xlsx(path):
    """REPORT_GIORNALIERO / LOG_GIORNALIERO / STATO_PARCO / FORECAST_GLS / None."""
    wb = _apri(path)
    try:
        nomi = wb.sheetnames
        if "LOG_GIORNALIERO" in nomi:
            return "LOG_GIORNALIERO"
        if "Stato parco" in nomi:
            return "STATO_PARCO"
        ws = wb[nomi[0]]
        testa = [[_norm(c) for c in r[:24]] for r in ws.iter_rows(min_row=1, max_row=8, values_only=True)]
        piatto = " | ".join(" | ".join(r) for r in testa)
        if "AUTISTI INDETERMINATI" in piatto and "MEZZI USCITI" in piatto:
            return "REPORT_GIORNALIERO"
        if "PREVISIONE VOLUMI" in piatto:
            return "FORECAST_GLS"
        return None
    finally:
        wb.close()


# ------------------------------------------------------------------ REPORT GIORNALIERO
# Foglio "Foglio1": riga 1 = gruppi, riga 2 = intestazioni, dati dalla riga 3. Una riga per giorno.
# Due gruppi hanno le stesse intestazioni (VAN L2H2, CASSONATI, SPONDA, MOTRICI): si leggono PER POSIZIONE.
REPORT_COLONNE = [
    ("data", "DATA"), ("giri_report", "GIRI"), ("aut_indeterminati", "AUTISTI INDETERMINATI"),
    ("aut_determinati", "AUTISTI DETERMINATI"), ("malattie", "MALATTIE"), ("ferie", "FERIE"),
    ("permessi", "PERMESSI"), ("altro", "ALTRO"), ("tot_autisti", "TOT AUTISTI"),
    ("mezzi_van", "VAN L2H2"), ("mezzi_cassonati", "CASSONATI"), ("mezzi_sponda", "SPONDA"),
    ("mezzi_motrici", "MOTRICI"), ("tot_mezzi", "TOT MEZZI"),
    ("merce_van", "VAN L2H2"), ("merce_cassonati", "CASSONATI"), ("merce_sponda", "SPONDA"),
    ("merce_motrici", "MOTRICI"), ("tot_merce_uscita", "TOT MERCE USCITA"),
    ("backlog_9002", "9002"), ("mancanze", "MANCANZE"), ("note", "NOTE"), ("uscita", "USCITA"), ("rientri", "RIENTRI"),
]


def leggi_report_giornaliero(path):
    """Ritorna dict(tipo, righe, avvisi). Si tengono solo i giorni con almeno un dato (il foglio ha gia' le date future, vuote).
    Un valore None e' "non compilato", diverso da 0."""
    wb = _apri(path)
    try:
        if "Foglio1" not in wb.sheetnames:
            raise FormatoNonValido("REPORT GIORNALIERO: manca il foglio 'Foglio1'")
        R = list(wb["Foglio1"].iter_rows(values_only=True))
    finally:
        wb.close()
    if len(R) < 3:
        raise FormatoNonValido("REPORT GIORNALIERO: foglio vuoto")
    h = [_norm(c) for c in R[1][:len(REPORT_COLONNE)]]
    attese = [a for _, a in REPORT_COLONNE]
    if h != attese:
        diff = [(i + 1, attese[i], h[i] if i < len(h) else "") for i in range(len(attese)) if i >= len(h) or h[i] != attese[i]]
        raise FormatoNonValido(f"REPORT GIORNALIERO: intestazione diversa dall'attesa (colonna, atteso, trovato): {diff}")
    out = dict(tipo="REPORT_GIORNALIERO", righe=[], avvisi=[])
    viste = set()
    for n, r in enumerate(R[2:], start=3):
        d = _data(r[0])
        if d is None:
            continue
        rec = {"data": d.isoformat(), "riga_file": n}
        for i, (campo, _) in enumerate(REPORT_COLONNE[1:], start=1):
            v = r[i] if i < len(r) else None
            rec[campo] = (str(v).strip() or None) if campo in ("note", "mancanze") and v is not None else _int(v)
        if all(rec[c] is None for c, _ in REPORT_COLONNE[1:]):
            continue
        if d.isoformat() in viste:
            out["avvisi"].append(f"riga {n}: data {d.isoformat()} ripetuta, tenuta la prima")
            continue
        viste.add(d.isoformat())
        out["righe"].append(rec)
    return out


def controlli_report_giornaliero(o):
    """C1: TOT AUTISTI = indeterminati + determinati + malattie + ferie + permessi + altro (e' l'organico del giorno, assenti compresi).
    C2: TOT MEZZI = somma dei 4 tipi. Dove non torna si segnala, non si corregge."""
    sei = ("aut_indeterminati", "aut_determinati", "malattie", "ferie", "permessi", "altro")
    e1 = [r["data"] for r in o["righe"] if r["tot_autisti"] and r["aut_indeterminati"] is not None
          and r["tot_autisti"] != sum(r[k] or 0 for k in sei)]
    e2 = [r["data"] for r in o["righe"] if r["tot_mezzi"] is not None
          and r["tot_mezzi"] != sum(r[k] or 0 for k in ("mezzi_van", "mezzi_cassonati", "mezzi_sponda", "mezzi_motrici"))]
    return dict(giorni=len(o["righe"]), tot_autisti_diverso=e1, tot_mezzi_diverso=e2, avvisi=len(o["avvisi"]),
                OK=bool(o["righe"]))


# ------------------------------------------------------------------ LOG GIORNALIERO
# Foglio "LOG_GIORNALIERO": intestazione alla riga 3, dati dalla riga 4. Una riga per autista (COD = PDA), giorno e giro.
LOG_COLONNE = ["DATA", "COD", "DRIVER", "TARGA", "COD.ZONA", "GIRO", "ENTRATA 1", "USCITA 1", "ENTRATA 2", "USCITA 2",
               "DURATA GIRO", "TEMPO IN GIRO", "TEMPO CARICO", "KM"]


def leggi_log_giornaliero(path):
    """Ritorna dict(tipo, righe, avvisi). E1 = arrivo in magazzino, U1 = partenza, E2 = rientro, U2 = fine giro.
    Le durate NON si leggono dal file: si ricalcolano dagli orari (nel file sono formule)."""
    wb = _apri(path)
    try:
        if "LOG_GIORNALIERO" not in wb.sheetnames:
            raise FormatoNonValido("LOG: manca il foglio 'LOG_GIORNALIERO'")
        it = wb["LOG_GIORNALIERO"].iter_rows(values_only=True)
        riga_h = None
        for n, r in enumerate(it, start=1):
            if _norm(r[0]) == "DATA" and _norm(r[1]) == "COD":
                riga_h, h = n, [_norm(c) for c in r[:len(LOG_COLONNE)]]
                break
            if n > 10:
                break
        if riga_h is None:
            raise FormatoNonValido("LOG: intestazione (DATA, COD, ...) non trovata nelle prime 10 righe")
        if h != LOG_COLONNE:
            raise FormatoNonValido(f"LOG: intestazione diversa dall'attesa: {h}")
        out = dict(tipo="LOG_GIORNALIERO", righe=[], avvisi=[], anomalie=dict(senza_targa=0, orari_non_validi=0, cod_non_numerico=0))
        for n, r in enumerate(it, start=riga_h + 1):
            d = _data(r[0])
            if d is None:
                continue
            cod = _int(r[1])
            if cod is None:
                out["anomalie"]["cod_non_numerico"] += 1
                continue
            targa = re.sub(r"[^A-Z0-9]", "", _norm(r[3])) or None
            if targa is None:
                out["anomalie"]["senza_targa"] += 1
            ore = {}
            for k, i in (("e1", 6), ("u1", 7), ("e2", 8), ("u2", 9)):
                ore[k] = _ora(r[i])
                if r[i] not in (None, "") and ore[k] is None:
                    out["anomalie"]["orari_non_validi"] += 1
            out["righe"].append(dict(data=d.isoformat(), pda=cod, autista=(str(r[2]).strip() if r[2] else None), targa=targa,
                                     zona=(_norm(r[4]) or None), giro=_int(r[5]) or 1, km=_int(r[13]), riga_file=n, **ore))
        return out
    finally:
        wb.close()


def controlli_log_giornaliero(o):
    chiavi = [(r["data"], r["pda"], r["giro"]) for r in o["righe"]]
    doppi = len(chiavi) - len(set(chiavi))
    return dict(righe=len(o["righe"]), chiavi_doppie=doppi, **o["anomalie"], OK=bool(o["righe"]))


# ------------------------------------------------------------------ STATO PARCO
# Foglio "Stato parco": intestazione alla riga 5 (N.RO, COMPAGNIA, VEICOLO, N.BUSTA, TARGA, PARK, ...). PARK = tipo di mezzo.
def leggi_stato_parco(path):
    wb = _apri(path)
    try:
        if "Stato parco" not in wb.sheetnames:
            raise FormatoNonValido("STATO PARCO: manca il foglio 'Stato parco'")
        R = list(wb["Stato parco"].iter_rows(values_only=True))
    finally:
        wb.close()
    ih = next((i for i, r in enumerate(R[:12]) if "TARGA" in [_norm(c) for c in r] and "PARK" in [_norm(c) for c in r]), None)
    if ih is None:
        raise FormatoNonValido("STATO PARCO: intestazione con TARGA e PARK non trovata")
    h = [_norm(c) for c in R[ih]]
    it, ip, iv, ic = h.index("TARGA"), h.index("PARK"), h.index("VEICOLO"), h.index("COMPAGNIA")
    out = dict(tipo="STATO_PARCO", righe=[], avvisi=[])
    viste = set()
    for n, r in enumerate(R[ih + 1:], start=ih + 2):
        targa = re.sub(r"[^A-Z0-9]", "", _norm(r[it]))
        if not targa:
            continue
        tipo = _norm(r[ip])
        if tipo not in TIPI_MEZZO:
            out["avvisi"].append(f"riga {n}: targa {targa} con PARK non previsto {tipo!r}")
            tipo = None
        if targa in viste:
            out["avvisi"].append(f"riga {n}: targa {targa} ripetuta, tenuta la prima")
            continue
        viste.add(targa)
        out["righe"].append(dict(targa=targa, tipo_mezzo=tipo, veicolo=_norm(r[iv]) or None, compagnia=_norm(r[ic]) or None))
    return out


def controlli_stato_parco(o):
    from collections import Counter
    return dict(targhe=len(o["righe"]), per_tipo=dict(Counter(r["tipo_mezzo"] for r in o["righe"])), avvisi=len(o["avvisi"]),
                OK=bool(o["righe"]) and not o["avvisi"])


# ------------------------------------------------------------------ FORECAST GLS
# File GLS "Previsione Volumi per data prevista consegna": una riga per sede, una colonna per giorno.
# La riga con le date e' quella che in colonna A ha "SEDE PUNTO"; la riga sopra-sopra ha "WEEK n".
def leggi_forecast_gls(path, sede="E3"):
    wb = _apri(path)
    try:
        R = list(wb[wb.sheetnames[0]].iter_rows(values_only=True))
    finally:
        wb.close()
    ih = next((i for i, r in enumerate(R[:30]) if _norm(r[0]) == "SEDE PUNTO"), None)
    if ih is None:
        raise FormatoNonValido("FORECAST: riga 'SEDE PUNTO' non trovata")
    riga = next((r for r in R[ih + 1:] if _norm(r[0]) == sede.upper()), None)
    if riga is None:
        raise FormatoNonValido(f"FORECAST: sede {sede} non trovata")
    out = dict(tipo="FORECAST_GLS", sede=sede, nome_sede=_norm(riga[1]), righe=[], avvisi=[])
    for j, c in enumerate(R[ih]):
        d = _data(c)
        if d is None:
            continue
        v = riga[j] if j < len(riga) else None
        if isinstance(v, (int, float)):
            out["righe"].append(dict(data=d.isoformat(), fcast=int(round(v))))
    return out


def controlli_forecast_gls(o):
    date = [r["data"] for r in o["righe"]]
    return dict(giorni=len(date), dal=min(date) if date else None, al=max(date) if date else None,
                totale=sum(r["fcast"] for r in o["righe"]), date_doppie=len(date) - len(set(date)),
                OK=bool(date) and len(date) == len(set(date)))


LETTORI_XLSX = {
    "REPORT_GIORNALIERO": (leggi_report_giornaliero, controlli_report_giornaliero),
    "LOG_GIORNALIERO": (leggi_log_giornaliero, controlli_log_giornaliero),
    "STATO_PARCO": (leggi_stato_parco, controlli_stato_parco),
    "FORECAST_GLS": (leggi_forecast_gls, controlli_forecast_gls),
}


def leggi_xlsx(path):
    tipo = classifica_xlsx(path)
    if tipo not in LETTORI_XLSX:
        return tipo, None, None
    leggi, controlla = LETTORI_XLSX[tipo]
    o = leggi(path)
    return tipo, o, controlla(o)


if __name__ == "__main__":
    import json
    import sys
    for p in sys.argv[1:]:
        t, o, c = leggi_xlsx(p)
        print(p, "->", t, json.dumps(c, ensure_ascii=False) if c else "non riconosciuto")
