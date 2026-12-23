"""Lettori di riferimento dei file di testo GLS E3 usati dal controllo giornaliero (versione 23/12/2026).

Tre stampe a colonne fisse, tutte riconosciute DAL CONTENUTO (i nomi dei file veri sono pieni di errori):
  CONSEGNE         "Stampa PDX Autista"          una riga per spedizione in consegna, con esito e ora
  RITIRI_ORARIO    "Stampa Ritiri del Giorno"    una riga per ritiro, con zona, esito, motivo e ora
  RITIRI_PANNELLO  "Stampa Pannello di Gestione" una riga per autista (PDA) e zona, con i totali dei ritiri
Il quarto tipo, MANDATO ("MANDATO DI PAGAMENTO"), ha il suo lettore in mandato_parser.py.

Uso:  python3 -I lettori_txt.py FILE [FILE...]      stampa tipo, data, righe e controlli di ogni file
Solo libreria standard, Python >= 3.8.
"""
import re
import sys
from datetime import date


def decodifica(raw):
    """I file nascono in Windows-1252; qualcuno e' stato risalvato in UTF-8."""
    if raw.startswith(b"\xef\xbb\xbf"):
        raw = raw[3:]
    try:
        return raw.decode("utf-8"), "utf-8"
    except UnicodeDecodeError:
        # alcuni byte (es. 0x9D) non esistono in cp1252: si sostituiscono, le colonne restano allineate
        return raw.decode("cp1252", errors="replace"), "cp1252"


def righe_byte(raw):
    """Righe del file in BYTE, senza il salto pagina. Le colonne fisse di GLS sono contate in byte:
    in un file UTF-8 una lettera accentata occupa 2 byte e una riga letta a caratteri risulta piu' corta
    (es. 'Società Coo': l'ora finisce una posizione prima). Per questo i campi si tagliano sui byte e poi si decodificano."""
    if raw.startswith(b"\xef\xbb\xbf"):
        raw = raw[3:]
    return [r.replace(b"\x0c", b"") for r in raw.replace(b"\r\n", b"\n").replace(b"\r", b"\n").split(b"\n")]


def _lettore_righe(raw):
    """Ritorna (righe in byte, funzione che decodifica un pezzo di riga)."""
    _, enc = decodifica(raw)
    return righe_byte(raw), (lambda b: b.decode(enc, errors="replace"))


def classifica(text):
    """Tipo di file dal contenuto delle prime righe. None = file non riconosciuto."""
    testa = text[:3000]
    if "MANDATO DI PAGAMENTO" in testa:
        return "MANDATO"
    if "Stampa PDX Autista" in testa:
        return "CONSEGNE"
    if "Stampa Ritiri del Giorno" in testa:
        # la stampa giusta e' quella di tutti i ritiri; esiste anche la stampa di un solo autista/zona, con altre colonne
        return "RITIRI_ORARIO" if "N.Ritiro       Rag. Sociale" in testa else "RITIRI_ALTRA_STAMPA"
    if "Stampa Pannello di Gestione" in testa:
        return "RITIRI_PANNELLO"
    return None


def _data2(s):
    """'27/11/26' -> date(2026, 11, 27)"""
    g, m, a = s.split("/")
    return date(2000 + int(a), int(m), int(g))


def _num_it(t):
    t = t.strip()
    if not t:
        return None
    return float(t.replace(".", "").replace(",", "."))


# Messaggi del sistema GLS che a volte finiscono dentro la stampa: si saltano e si contano.
#   "mv: cannot stat '/usr/dcom/DBCONSEGNE/...'"   "chmod: changing permissions of ..."
#   "** Impossibile visualizzare il valore -107535628 usando zzzzzzzzz. (74)"
RE_SISTEMA = re.compile(r"^\s*((mv|chmod|cp|rm|ls): |\*\* Impossibile visualizzare)")


def _spans(riga_trattini):
    return [(m.start(), m.end()) for m in re.finditer(r"-+", riga_trattini)]


# ------------------------------------------------------------------------------------------------
# CONSEGNE - Stampa PDX Autista
# ------------------------------------------------------------------------------------------------
RE_C_AUT = re.compile(r"^\s*Autista:\s+(\d+)\s+(.*?)\s+Consegne del:\s+(\d{2}/\d{2}/\d{2})\s*$")
RE_C_STAMPA = re.compile(r"^\s*Data:\s+(\d{2}/\d{2}/\d{2})\s")
RE_C_RIGA = re.compile(r"^.{3} [ \d]{9} ")
RE_C_TOT = re.compile(r"^\s*Totale (.+?)\.*:\s+(\d+)\s*$")
RE_C_INCASSI = re.compile(r"^\s*(Totale da Incassare|Totale\s+Incassato|Differenza):\s+(-?[\d.]+,\d{2})\s*$")
C_TRATTINI = "--- --------- ----------- -------------------- -------------------- ----------- - ------ ---- ----------------------------------------"
# posizioni (da 0, fine esclusa) ricavate dalla riga di trattini
C_POS = dict(sig=(0, 3), sped=(4, 13), lettura=(14, 25), destinatario=(26, 46), localita=(47, 67),
             incasso=(68, 79), firmato=(80, 81), giacenza=(82, 88), shop=(89, 93), esito=(94, 129), ora=(129, 134))
C_TOTALI = {"PDX": "tot_pdx", "PDX Palmare": "tot_pdx_palmare", "Sped. in Consegna": "tot_in_consegna",
            "Consegnate": "tot_consegnate", "Non Consegnate": "tot_non_consegnate", "Shop": "tot_shop",
            "Senza Esito": "tot_senza_esito",
            "Trasmesse via SMS": "tot_sms"}


def leggi_consegne(raw, nome=""):
    """Ritorna dict(tipo, data, stampato_il, righe, blocchi, avvisi, anomalie).
    righe: una per spedizione. blocchi: uno per autista con i totali scritti nel file."""
    LB, dec = _lettore_righe(raw)
    out = dict(tipo="CONSEGNE", file=nome, data=None, stampato_il=None, righe=[], blocchi=[], avvisi=[],
               anomalie=dict(ore_non_valide=0, righe_di_sistema=0))
    blocco = None
    date_viste = set()
    for i, lb in enumerate(LB):
        l = dec(lb)
        s = l.strip()
        if not s:
            continue
        if RE_SISTEMA.match(l):
            out["anomalie"]["righe_di_sistema"] += 1
            continue
        m = RE_C_AUT.match(l)
        if m:
            pda, descr, d = int(m.group(1)), m.group(2).strip(), _data2(m.group(3))
            date_viste.add(d)
            # un autista continua su piu' pagine: stesso blocco se stesso PDA e stessa data
            if blocco is None or blocco["pda"] != pda or blocco["data"] != d.isoformat():
                blocco = dict(pda=pda, descrizione=descr, data=d.isoformat(), n_righe=0)
                out["blocchi"].append(blocco)
            continue
        m = RE_C_STAMPA.match(l)
        if m:
            out["stampato_il"] = _data2(m.group(1)).isoformat()   # giorno in cui e' stata fatta la stampa, NON il giorno delle consegne
            continue
        if s.startswith("---"):
            if s != C_TRATTINI:
                raise ValueError(f"{nome} riga {i + 1}: riga di trattini diversa da quella attesa")
            continue
        if s.startswith(("Stampa PDX Autista", "Sig  N. Sped.")):
            continue
        m = RE_C_INCASSI.match(l)
        if m:
            if blocco is not None:
                blocco[{"Totale da Incassare": "da_incassare", "Differenza": "differenza_incasso"}.get(m.group(1), "incassato")] = _num_it(m.group(2))
            continue
        m = RE_C_TOT.match(l)
        if m:
            chiave = C_TOTALI.get(m.group(1).strip())
            if chiave is None:
                out["avvisi"].append(f"riga {i + 1}: totale sconosciuto {m.group(1)!r}")
            elif blocco is not None:
                blocco[chiave] = int(m.group(2))
            continue
        if RE_C_RIGA.match(l) and blocco is not None:
            f = {k: dec(lb[a:b]) for k, (a, b) in C_POS.items()}      # taglio sui BYTE
            ora = f["ora"].strip()
            if ora and not (re.match(r"^\d{2}:\d{2}$", ora) and ora[:2] < "24" and ora[3:] < "60"):
                out["anomalie"]["ore_non_valide"] += 1               # es. ':' senza cifre: si tiene la riga, ora vuota
                ora = ""
            if f["firmato"] not in ("S", "N", "*", " ", ""):
                raise ValueError(f"{nome} riga {i + 1}: colonna S non valida {f['firmato']!r}")
            esito = f["esito"].strip()
            # l'incasso e' l'ultimo numero tra la posizione 56 e la 80: la localita' a volte sconfina nel campo
            tok = dec(lb[56:80]).split()
            incasso = _num_it(tok[-1]) if tok and re.match(r"^-?[\d.]+,\d{2}$", tok[-1]) else None
            gls_point = "GLS POINT" in esito.upper()
            out["righe"].append(dict(
                data=blocco["data"], pda=blocco["pda"],
                spedizione=f"{f['sig'].strip()} {f['sped'].strip()}",
                lettura=int(f["lettura"]) if f["lettura"].strip().isdigit() else None,
                destinatario=f["destinatario"].strip(), localita=f["localita"].strip(), incasso=incasso,
                firmato=f["firmato"].strip(), giacenza=f["giacenza"].strip(), shop=f["shop"].strip(),
                esito=esito, ora=ora or None,
                consegnata=(f["firmato"] == "S") or gls_point,   # GLS Point conta come consegnata
                gls_point=gls_point, riga_file=i + 1))
            blocco["n_righe"] += 1
            continue
        out["avvisi"].append(f"riga {i + 1}: non riconosciuta: {s[:70]!r}")
    if len(date_viste) != 1:
        out["avvisi"].append(f"date diverse nello stesso file: {sorted(d.isoformat() for d in date_viste)}")
    out["data"] = min(date_viste).isoformat() if date_viste else None
    return out


def controlli_consegne(o):
    """C1: righe lette per autista = 'Totale Sped. in Consegna' del file. C2: righe con S = 'Totale Consegnate'."""
    e1 = [b["pda"] for b in o["blocchi"] if "tot_in_consegna" in b and b["tot_in_consegna"] != b["n_righe"]]
    per = {}
    for r in o["righe"]:
        per.setdefault(r["pda"], [0, 0])
        per[r["pda"]][0] += r["firmato"] == "S"
    e2 = [b["pda"] for b in o["blocchi"] if "tot_consegnate" in b and per.get(b["pda"], [0])[0] != b["tot_consegnate"]]
    senza_tot = [b["pda"] for b in o["blocchi"] if "tot_in_consegna" not in b]
    doppie = len(o["righe"]) - len({(r["pda"], r["spedizione"]) for r in o["righe"]})
    return dict(C1_righe_diverse_da_totale=e1, C2_consegnate_diverse=e2, blocchi_senza_totali=senza_tot,
                spedizioni_doppie_stesso_autista=doppie, avvisi=len(o["avvisi"]),
                OK=not e1 and not e2 and not o["avvisi"] and o["data"] is not None)


# ------------------------------------------------------------------------------------------------
# RITIRI_ORARIO - Stampa Ritiri del Giorno
# ------------------------------------------------------------------------------------------------
RE_R_PERIODO = re.compile(r"^\s*Dal:\s+(\d{2}/\d{2}/\d{2})\s+Al:\s+(\d{2}/\d{2}/\d{2})")
R_TRATTINI = "-------------- ----------------- ----------------- ------------- ------------------ ---- ------- - --- --------------- -------- -------- ----------- ---------------- ---"
R_NOMI = ["n_ritiro", "ragione_sociale", "indirizzo", "localita", "richiedente", "zona", "intras", "esito_sn",
          "cod", "motivazione", "data_esito", "ora_esito", "ddt", "spedizione", "nc"]


RE_R_TOT = re.compile(r"^\s*(\d+)\s+Ritiri Totali\s*$")


def leggi_ritiri_orario(raw, nome=""):
    """Una riga per ritiro. Le righe di continuazione (solo colonna Spedizione) aggiungono spedizioni al ritiro prima."""
    LB, dec = _lettore_righe(raw)
    out = dict(tipo="RITIRI_ORARIO", file=nome, data=None, dal=None, al=None, righe=[], avvisi=[],
               totale_dichiarato=None, anomalie=dict(ore_non_valide=0, righe_di_sistema=0, righe_ripetute=0))
    sp = _spans(R_TRATTINI)
    pos = dict(zip(R_NOMI, sp))
    for i, lb in enumerate(LB):
        l = dec(lb)
        s = l.strip()
        if not s:
            continue
        if RE_SISTEMA.match(l):
            out["anomalie"]["righe_di_sistema"] += 1
            continue
        m = RE_R_PERIODO.match(l)
        if m:
            dal, al = _data2(m.group(1)).isoformat(), _data2(m.group(2)).isoformat()
            if out["dal"] and (out["dal"], out["al"]) != (dal, al):
                out["avvisi"].append(f"riga {i + 1}: periodo diverso")
            out["dal"], out["al"] = dal, al
            continue
        if s.startswith("---"):
            if s != R_TRATTINI:
                raise ValueError(f"{nome} riga {i + 1}: riga di trattini diversa da quella attesa")
            continue
        if s.startswith(("Stampa Ritiri del Giorno", "N.Ritiro", "Data     Ora")):
            continue
        m = RE_R_TOT.match(l)
        if m:
            out["totale_dichiarato"] = int(m.group(1))                # ultima riga del file: "721   Ritiri Totali"
            continue
        f = {k: dec(lb[a:b]).strip() for k, (a, b) in pos.items()}   # taglio sui BYTE
        if re.match(r"^\S{14}( |$)", l) and not l.startswith("-"):
            ora = f["ora_esito"]
            if ora and not (re.match(r"^\d{4}$", ora) and ora[:2] < "24" and ora[2:] < "60"):
                out["anomalie"]["ore_non_valide"] += 1               # es. '..90'
                ora = ""
            ora = ora or None
            d = _data2(f["data_esito"]).isoformat() if re.match(r"^\d{2}/\d{2}/\d{2}$", f["data_esito"]) else None
            if out["righe"] and out["righe"][-1]["n_ritiro"] == f["n_ritiro"]:
                # dopo un messaggio di sistema la stampa ripete la riga dello stesso ritiro: e' lo stesso ritiro, non uno nuovo
                out["anomalie"]["righe_ripetute"] += 1
                if f["spedizione"]:
                    out["righe"][-1]["spedizioni"].append(f["spedizione"])
                continue
            out["righe"].append(dict(
                n_ritiro=f["n_ritiro"], ragione_sociale=f["ragione_sociale"], localita=f["localita"],
                richiedente=f["richiedente"], zona=f["zona"].upper(), intras=f["intras"],
                esito_sn=f["esito_sn"], cod=f["cod"], motivazione=f["motivazione"],
                data_esito=d, ora_esito=(f"{ora[:2]}:{ora[2:]}" if ora else None),
                ddt=f["ddt"], spedizioni=[f["spedizione"]] if f["spedizione"] else [],
                fatto=f["esito_sn"] == "S", riga_file=i + 1))
            continue
        if dec(lb[:pos["spedizione"][0]]).strip() == "" and f["spedizione"] and out["righe"]:
            out["righe"][-1]["spedizioni"].append(f["spedizione"])
            continue
        out["avvisi"].append(f"riga {i + 1}: non riconosciuta: {s[:70]!r}")
    out["data"] = out["dal"]
    if out["dal"] != out["al"]:
        out["avvisi"].append(f"il file copre piu' giorni: {out['dal']}..{out['al']}")
    return out


def controlli_ritiri_orario(o):
    doppi = len(o["righe"]) - len({r["n_ritiro"] for r in o["righe"]})
    tot_ok = o["totale_dichiarato"] is None or o["totale_dichiarato"] == len(o["righe"])
    return dict(n_ritiro_doppi=doppi, righe_diverse_da_ritiri_totali=not tot_ok, manca_riga_ritiri_totali=o["totale_dichiarato"] is None,
                avvisi=len(o["avvisi"]), OK=not o["avvisi"] and o["data"] is not None and tot_ok)


# ------------------------------------------------------------------------------------------------
# RITIRI_PANNELLO - Stampa Pannello di Gestione
# ------------------------------------------------------------------------------------------------
RE_P_DATA = re.compile(r"^\s*Data:\s+(\d{2}/\d{2}/\d{2})\s+Da PDA:")
P_TRATTINI = "---- ---------- ---- --- --- --- --- --- ---- --- --- ------- ------- --------"
P_NOMI = ["pda", "autista", "zona", "rit", "tra", "con", "eff", "non", "col", "ban", "fs", "peso", "vol", "cubo"]


def leggi_ritiri_pannello(raw, nome=""):
    """Una riga per autista (PDA) e zona. rit = ritiri affidati, eff = fatti, non = non fatti.
    pda = None per le zone non ancora assegnate a un autista. Un valore '???' (numero piu' largo della colonna) diventa None."""
    LB, dec = _lettore_righe(raw)
    out = dict(tipo="RITIRI_PANNELLO", file=nome, data=None, righe=[], avvisi=[],
               anomalie=dict(valori_illeggibili=0, righe_di_sistema=0))
    pos = dict(zip(P_NOMI, _spans(P_TRATTINI)))
    date_viste = set()

    def intero(t):
        if not t:
            return 0
        if t.isdigit():
            return int(t)
        out["anomalie"]["valori_illeggibili"] += 1
        return None

    def decimale(t):
        if not t:
            return 0.0
        if re.match(r"^-?[\d.]+,\d+$", t):
            return _num_it(t)
        out["anomalie"]["valori_illeggibili"] += 1
        return None

    for i, lb in enumerate(LB):
        l = dec(lb)
        s = l.strip()
        if not s:
            continue
        if RE_SISTEMA.match(l):
            out["anomalie"]["righe_di_sistema"] += 1
            continue
        m = RE_P_DATA.match(l)
        if m:
            date_viste.add(_data2(m.group(1)).isoformat())
            continue
        if s.startswith("---"):
            if s != P_TRATTINI:
                raise ValueError(f"{nome} riga {i + 1}: riga di trattini diversa da quella attesa")
            continue
        if s.startswith(("Stampa Pannello di Gestione", "Da Zona:", "Solo Sede:", "Da Trasmettere:", "PDA Autista")):
            continue
        f = {k: dec(lb[a:b]).strip() for k, (a, b) in pos.items()}   # taglio sui BYTE
        if (f["pda"].isdigit() or f["pda"] == "") and f["zona"] and (f["rit"].isdigit() or f["rit"] == "" or set(f["rit"]) == {"?"}):
            n = lambda k: intero(f[k])
            out["righe"].append(dict(pda=int(f["pda"]) if f["pda"] else None, autista=f["autista"], zona=f["zona"].upper(),
                                     rit=n("rit"), tra=n("tra"), con=n("con"), eff=n("eff"), non=n("non"), col=n("col"),
                                     ban=n("ban"), peso=decimale(f["peso"]), vol=decimale(f["vol"]),
                                     cubo=decimale(f["cubo"]), riga_file=i + 1))
            continue
        out["avvisi"].append(f"riga {i + 1}: non riconosciuta: {s[:70]!r}")
    if len(date_viste) != 1:
        out["avvisi"].append(f"date nel file: {sorted(date_viste)}")
    out["data"] = min(date_viste) if date_viste else None
    return out


def controlli_ritiri_pannello(o):
    doppi = len(o["righe"]) - len({(r["pda"], r["zona"]) for r in o["righe"]})
    return dict(pda_zona_doppi=doppi, avvisi=len(o["avvisi"]), OK=not o["avvisi"] and o["data"] is not None)


LETTORI = {"CONSEGNE": (leggi_consegne, controlli_consegne),
           "RITIRI_ORARIO": (leggi_ritiri_orario, controlli_ritiri_orario),
           "RITIRI_PANNELLO": (leggi_ritiri_pannello, controlli_ritiri_pannello)}


def leggi_file(path):
    """Decodifica, riconosce il tipo e legge. Ritorna (tipo, dati, controlli); dati = None se il tipo non e' gestito qui."""
    raw = open(path, "rb").read()
    text, _ = decodifica(raw)
    tipo = classifica(text)
    if tipo not in LETTORI:
        return tipo, None, None
    leggi, controlla = LETTORI[tipo]
    o = leggi(raw, path.replace("\\", "/").split("/")[-1])
    return tipo, o, controlla(o)


if __name__ == "__main__":
    for p in sys.argv[1:]:
        tipo, o, c = leggi_file(p)
        if o is None:
            print(f"{p}: tipo {tipo}")
            continue
        print(f"{o['file']}: {tipo} del {o['data']} righe {len(o['righe'])} controlli {c}")
        for a in o["avvisi"][:5]:
            print("   AVVISO", a)
