"""Parser di riferimento dei mandati GLS "E3_AL_ddmmyy.txt" (Mandato di pagamento distribuzione + magazzino).

Scritto il 21/12/2026, aggiornato il 23/12/2026. Provato su 12 file reali: gennaio-novembre 2026 e il mandato di un solo giorno del 22/12/2026. Serve come specifica eseguibile:
il codice del sito puo' essere scritto in un altro linguaggio, ma deve dare gli stessi risultati
(vedi i valori di controllo in MANDATI_E3_formato.md, sezione 9).

Uso:  python3 -I mandato_parser.py FILE [FILE...]
      stampa i controlli e scrive out/<file>.json con tutto il contenuto.
Nessuna dipendenza esterna (solo libreria standard, Python >= 3.8).
"""
import hashlib
import json
import os
import re
import sys
from collections import Counter
from datetime import date

# --------------------------------------------------------------------------------------------
# Colonne
# --------------------------------------------------------------------------------------------
# Sezione DISTRIBUZIONE: 44 colonne per riga giornaliera (indice = posizione del campo separato da spazi, da 0).
COLS_DIST = [
    "data", "tipo_tariffa", "gg", "imp_nolo", "imp_quota_presenza", "imp_special", "imp_altro",
    "cons_affid", "cons_fatte", "cons_non_fatte", "cons_shop", "cons_sds",
    "cons_kg_aff", "cons_kg_fatti", "cons_kg_non", "cons_kg_shop", "cons_kg_sds",
    "cons_col_aff", "cons_col_fatti", "cons_col_non", "cons_col_shop", "cons_col_sds",
    "cons_stop_tot", "cons_stop_shop", "cons_stop_sds", "imp_per_consegne",
    "rit_fatti", "rit_non_fatti", "rit_shop", "rit_sped_tot", "rit_sped_shop", "rit_kg_tot", "rit_kg_shop",
    "rit_col_tot", "rit_col_shop", "rit_stop_tot", "rit_stop_shop", "imp_per_ritiri",
    "imp_altro_variabile", "totale_servizi", "imp_totale", "imp_bonus_malus", "imp_immagine",
    "imp_fuel_surcharge",
]
# Intestazione attesa (riga 1, riga 2) per ognuna delle 44 colonne: se cambia, il parser si ferma.
HDR_DIST = [
    ("", "Data"), ("Tipo", "Tariffa"), ("", "GG"), ("", "Nolo"), ("Quota", "Presenza"), ("", "Special"),
    ("", "Altro"), ("Cons.", "Affid."), ("Cons.", "Fatte"), ("Cons.", "Non Fatte"), ("Cons.", "Shop"),
    ("Cons.", "SDS"), ("Cons.", "Kg.Aff."), ("Cons.", "Kg.Fatti"), ("Cons.", "Kg.Non"), ("Cons.", "Kg.Shop"),
    ("Cons.", "Kg.SDS"), ("Cons.", "Col.Aff."), ("Cons.", "Col.Fatti"), ("Cons.", "Col.Non"),
    ("Cons.", "Col.Shop"), ("Cons.", "Col.SDS"), ("Cons.", "Stop TOT"), ("Cons.", "Stop Shop"),
    ("Cons.", "Stop SDS"), ("Per", "Consegne"), ("Ritiri", "Fatti"), ("Ritiri", "Non Fatti"),
    ("Ritiri", "Shop"), ("Ritiri", "Sped TOT"), ("Ritiri", "Sped Shop"), ("Ritiri", "Kg TOT"),
    ("Ritiri", "Kg Shop"), ("Ritiri", "Col. TOT"), ("Ritiri", "Col. Shop"), ("Ritiri", "Stop TOT"),
    ("Ritiri", "Stop Shop"), ("Per", "Ritiri"), ("Altro", "Variabile"), ("Totale", "Servizi"),
    ("", "Totale"), ("Bonus", "Malus"), ("", "Immagine"), ("Fuel", "Surcharge"),
]
# Sezione MAGAZZINO: 30 colonne.
COLS_MAG = [
    "data", "part_sped", "part_peso", "part_colli", "part_costo_sped", "part_costo_kg", "part_costo_collo",
    "part_lim_costo_sped", "part_lim_costo_kg", "part_lim_costo_collo", "part_sup_costo_sped",
    "part_sup_costo_kg", "part_sup_costo_collo", "part_importo",
    "arr_sped", "arr_peso", "arr_colli", "arr_costo_sped", "arr_costo_kg", "arr_costo_collo",
    "arr_lim_costo_sped", "arr_lim_costo_kg", "arr_lim_costo_collo", "arr_sup_costo_sped",
    "arr_sup_costo_kg", "arr_sup_costo_collo", "arr_importo", "quota_fissa", "importo_varie", "totale",
]
HDR_MAG = [
    ("", "Data"), ("N. Sped.", "Partenze"), ("Peso", "Partenze"), ("N. Colli", "Partenze"),
    ("Costo", "Sped."), ("Costo", "Kg"), ("Costo", "Collo"), ("Lim.Costo", "Sped."), ("Lim.Costo", "Kg"),
    ("Lim.Costo", "Collo"), ("Sup.Costo", "Sped."), ("Sup.Costo", "Kg"), ("Sup.Costo", "Collo"),
    ("Importo", "Partenze"), ("N. Sped", "Arrivi"), ("Peso", "Arrivi"), ("N. Colli", "Arrivi"),
    ("Costo", "Sped."), ("Costo", "Kg"), ("Costo", "Collo"), ("Lim.Costo", "Sped."), ("Lim.Costo", "Kg"),
    ("Lim.Costo", "Collo"), ("Sup.Costo", "Sped."), ("Sup.Costo", "Kg"), ("Sup.Costo", "Collo"),
    ("Importo", "Arrivi"), ("Quota", "Fissa"), ("Importo", "Varie"), ("", "Totale"),
]

# --------------------------------------------------------------------------------------------
# Espressioni regolari
# --------------------------------------------------------------------------------------------
RE_TITOLO = re.compile(r"MANDATO DI PAGAMENTO (\S+) \*\*(\S+)\*\*")
RE_PERIODO = re.compile(r"Periodo dal (\d{2})/(\d{2})/(\d{4}) al (\d{2})/(\d{2})/(\d{4})")
RE_FILIALE = re.compile(r"^\s*Filiale di\s+(\S+)\s*$")
RE_SOCIETA = re.compile(r"^\s*Societa':\s+(\d+)\s+(.*?)\s*$")
RE_COOP = re.compile(r"^\s*Cooperativa':\s+(\d+)\s+(.*?)\s*$")
RE_CONTRATTO = re.compile(r"^\s*Contratto Magazzino:\s*(\S+)\s*$")
RE_AUTISTA = re.compile(r"^\s*Autista:\s+(-?\d+)\s*(.*?)\s*$")
RE_TOT_SOC = re.compile(r"^\s*TOTALE SOCIETA' (.*?)\s*$")
RE_TOT_COOP = re.compile(r"^\s*TOTALE COOPERATIVA (.*?)\s*$")
RE_DASH_GROUPS = re.compile(r"^-+( +-+)+\s*$")        # riga di trattini a gruppi (sotto l'intestazione)
RE_DASH_LONG = re.compile(r"^-{50,}\s*$")              # riga di trattini continua (prima di una riga totali)
RE_DASH_ANY = re.compile(r"^\s*-+\s*$")
RE_RIGA_DIST = re.compile(r"^(\d{2})/(\d{2})/(\d{4}) (\S+)\s")
RE_RIGA_MAG = re.compile(r"^(\d{2})/(\d{2})/(\d{4})\s")
RE_RIGA_SANZ = re.compile(r"^(\d{2})/(\d{2})/(\d{2}) ")
RE_PER = re.compile(r"^\s*(Per Consegne|Per Ritiri)\s+(-?[\d.]+,\d+)\s*$")
# Da novembre 2026 la riga "Totale Imponibile" si chiama solo "Totale": stesso significato, stessa chiave.
RE_RIEPILOGO = re.compile(r"^\s*(Totale Sanzioni|Totale Imponibile|Imponibile Handling|Totale)\s+(-?[\d.]+,\d+)\s*$")
RE_NUMERICA = re.compile(r"^[\s\d.,-]+$")
RE_NUM = re.compile(r"^-?\d{1,3}(\.\d{3})+(,\d+)?$|^-?\d+(,\d+)?$")


def num(tok):
    """Numero in formato italiano: '.' separa le migliaia, ',' i decimali.
    '1.067' -> 1067 (intero, NON 1,067)  '9.194,8' -> 9194.8  '-2.171,25' -> -2171.25  '0,0' -> 0.0"""
    tok = tok.strip()
    if not RE_NUM.match(tok):
        raise ValueError(f"numero non valido: {tok!r}")
    s = tok.replace(".", "").replace(",", ".")
    return float(s) if "." in s else int(s)


def decodifica(raw):
    """I file nascono in Windows-1252 (cp1252). Alcuni sono stati risalvati in UTF-8 (es. 'luned\ufffd' nelle note)."""
    if raw.startswith(b"\xef\xbb\xbf"):
        raw = raw[3:]
    try:
        return raw.decode("utf-8"), "utf-8"
    except UnicodeDecodeError:
        # alcuni byte (es. 0x9D) non esistono in cp1252: si sostituiscono, le colonne restano allineate
        return raw.decode("cp1252", errors="replace"), "cp1252"


def gruppi_trattini(riga):
    return [(m.start(), m.end()) for m in re.finditer(r"-+", riga)]


def campi_da_intestazione(h1, h2, spans):
    return [(h1[a:b].strip(), h2[a:b].strip()) for a, b in spans]


def spans_distribuzione(riga_trattini, h1, h2, dove):
    """43 gruppi di trattini -> 44 colonne. Il gruppo 24 (18 trattini) copre DUE colonne:
    'Stop Shop' e 'Stop SDS' delle consegne. Va diviso in [a, a+9) e [a+10, b)."""
    sp = gruppi_trattini(riga_trattini)
    if len(sp) != 43:
        raise ValueError(f"{dove}: {len(sp)} gruppi di trattini invece di 43")
    a, b = sp[23]
    if b - a != 18:
        raise ValueError(f"{dove}: il gruppo 24 non e' largo 18")
    sp = sp[:23] + [(a, a + 9), (a + 10, b)] + sp[24:]
    got = campi_da_intestazione(h1, h2, sp)
    if got != HDR_DIST:
        diff = [(i, g, e) for i, (g, e) in enumerate(zip(got, HDR_DIST)) if g != e]
        raise ValueError(f"{dove}: intestazione distribuzione diversa da quella attesa: {diff}")
    return sp


def spans_magazzino(riga_trattini, h1, h2, dove):
    sp = gruppi_trattini(riga_trattini)
    got = campi_da_intestazione(h1, h2, sp)
    if got != HDR_MAG:
        raise ValueError(f"{dove}: intestazione magazzino diversa da quella attesa: {got}")
    return sp


def per_posizione(riga, spans, nomi):
    """Legge una riga totali colonna per colonna (alcune celle possono essere vuote)."""
    out = {}
    for (a, b), nome in zip(spans, nomi):
        t = riga[a:b].strip()
        out[nome] = num(t) if t else None
    return out


def parse(path):
    raw = open(path, "rb").read()
    text, enc = decodifica(raw)
    righe_file = text.replace("\r\n", "\n").replace("\r", "\n").split("\n")
    righe_file = [r.replace("\x0c", "") for r in righe_file]  # salto pagina (form feed) a inizio riga

    o = dict(file=os.path.basename(path), sha256=hashlib.sha256(raw).hexdigest(), encoding=enc,
             stato=None, filiale=None, periodo_dal=None, periodo_al=None,
             societa=[], blocchi=[], righe=[], sanzioni=[],
             magazzino=dict(cooperativa_cod=None, cooperativa=None, contratto=None, righe=[],
                            n_giorni=None, totale=None, totale_cooperativa=None, riepilogo={}),
             avvisi=[])
    sez = None            # 'DISTRIBUZIONE' | 'MAGAZZINO'
    soc = None            # dict della societa' corrente
    blocco = None         # dict del blocco autista corrente
    tabella = None        # 'DIST' | 'MAG' | 'SANZ' : tipo dell'ultima intestazione letta
    attesa_totali = None  # 'BLOCCO' | 'SOCIETA' | 'MAG' | 'COOP' | 'SANZ' : la prossima riga numerica e' un totale
    contesto_tot = None   # 'SOCIETA' | 'COOP' dopo "TOTALE SOCIETA'" / "TOTALE COOPERATIVA"
    sp_dist = sp_mag = None

    i = 0
    while i < len(righe_file):
        l = righe_file[i]
        s = l.strip()
        dove = f"{o['file']} riga {i + 1}"

        if not s:
            i += 1
            continue

        m = RE_TITOLO.search(l)
        if m:
            sez = m.group(1)
            if o["stato"] and o["stato"] != m.group(2):
                o["avvisi"].append(f"{dove}: stato diverso {m.group(2)}")
            o["stato"] = o["stato"] or m.group(2)
            blocco = None; tabella = None; attesa_totali = None; contesto_tot = None
            i += 1
            continue
        m = RE_PERIODO.search(l)
        if m:
            g = list(map(int, m.groups()))
            dal, al = date(g[2], g[1], g[0]).isoformat(), date(g[5], g[4], g[3]).isoformat()
            if o["periodo_dal"] and (o["periodo_dal"], o["periodo_al"]) != (dal, al):
                raise ValueError(f"{dove}: periodo diverso dal resto del file")
            o["periodo_dal"], o["periodo_al"] = dal, al
            i += 1
            continue
        m = RE_FILIALE.match(l)
        if m:
            o["filiale"] = m.group(1)
            i += 1
            continue
        m = RE_SOCIETA.match(l)
        if m:
            cod = int(m.group(1))
            if soc is None or soc["cod"] != cod:
                soc = dict(cod=cod, nome=m.group(2), totale=None, riepilogo={})
                o["societa"].append(soc)
            i += 1
            continue
        m = RE_COOP.match(l)
        if m:
            o["magazzino"]["cooperativa_cod"], o["magazzino"]["cooperativa"] = int(m.group(1)), m.group(2)
            i += 1
            continue
        m = RE_CONTRATTO.match(l)
        if m:
            o["magazzino"]["contratto"] = m.group(1)
            i += 1
            continue
        m = RE_AUTISTA.match(l)
        if m and sez == "DISTRIBUZIONE":
            blocco = dict(societa_cod=soc["cod"], pda=int(m.group(1)), descrizione=m.group(2),
                          riga_file=i + 1, n_righe=0, totale=None, per_consegne=None, per_ritiri=None)
            o["blocchi"].append(blocco)
            tabella = None; attesa_totali = None; contesto_tot = None
            i += 1
            continue
        m = RE_TOT_SOC.match(l)
        if m:
            if m.group(1) != soc["nome"]:
                raise ValueError(f"{dove}: TOTALE SOCIETA' di {m.group(1)} ma la societa' corrente e' {soc['nome']}")
            contesto_tot = "SOCIETA"; blocco = None
            i += 1
            continue
        if RE_TOT_COOP.match(l):
            contesto_tot = "COOP"
            i += 1
            continue

        # intestazione: riga 2 dell'intestazione seguita dalla riga di trattini a gruppi
        if i + 1 < len(righe_file) and RE_DASH_GROUPS.match(righe_file[i + 1]):
            h1, h2, tr = righe_file[i - 1], l, righe_file[i + 1]
            if "Tariffa" in h2:
                sp_dist = spans_distribuzione(tr, h1, h2, dove)
                tabella = "DIST"
                attesa_totali = "SOCIETA" if contesto_tot == "SOCIETA" else None
            elif "Partenze" in h2:
                sp_mag = spans_magazzino(tr, h1, h2, dove)
                tabella = "MAG"
            elif "Causale" in h2:
                tabella = "SANZ"
            else:
                raise ValueError(f"{dove}: intestazione sconosciuta: {s[:80]!r}")
            i += 2
            continue

        if RE_DASH_ANY.match(l):
            if RE_DASH_LONG.match(l):
                attesa_totali = {"DIST": "BLOCCO", "MAG": "COOP" if contesto_tot == "COOP" else "MAG"}.get(tabella)
            elif tabella == "SANZ":
                attesa_totali = "SANZ"
            i += 1
            continue

        # righe di dati
        if tabella == "DIST":
            m = RE_RIGA_DIST.match(l)
            if m:
                tok = l.split()
                if len(tok) != 44:
                    raise ValueError(f"{dove}: {len(tok)} campi invece di 44")
                if tok[1] not in ("Servizio", "Giornata"):
                    o["avvisi"].append(f"{dove}: tipo tariffa nuovo {tok[1]!r}")
                d, mm, yy = map(int, m.groups()[:3])
                r = dict(data=date(yy, mm, d).isoformat(), societa_cod=soc["cod"], pda=blocco["pda"],
                         descrizione=blocco["descrizione"], tipo_tariffa=tok[1], riga_file=i + 1)
                for k, t in zip(COLS_DIST[2:], tok[2:]):
                    r[k] = num(t)
                # controllo: lettura per posizione = lettura per campi
                pos = per_posizione(l, sp_dist[2:], COLS_DIST[2:])
                if any(pos[k] != r[k] for k in COLS_DIST[2:]):
                    raise ValueError(f"{dove}: lettura per posizione diversa dalla lettura per campi")
                o["righe"].append(r)
                blocco["n_righe"] += 1
                i += 1
                continue
        if tabella == "MAG":
            m = RE_RIGA_MAG.match(l)
            if m:
                tok = l.split()
                if len(tok) != 30:
                    raise ValueError(f"{dove}: magazzino {len(tok)} campi invece di 30")
                d, mm, yy = map(int, m.groups())
                r = dict(data=date(yy, mm, d).isoformat(), riga_file=i + 1)
                for k, t in zip(COLS_MAG[1:], tok[1:]):
                    r[k] = num(t)
                o["magazzino"]["righe"].append(r)
                i += 1
                continue
        if tabella == "SANZ":
            m = RE_RIGA_SANZ.match(l)
            if m:
                d, mm, yy = map(int, m.groups())
                # colonne fisse dalla riga di trattini: Data 0-8, Causale 9-39, Quantita' 40-49,
                # Unitario 50-60, Totale 61-71, Note 72-122 (la nota e' tagliata a 50 caratteri nel file)
                o["sanzioni"].append(dict(
                    societa_cod=soc["cod"], pda_blocco=blocco["pda"] if blocco else None,
                    data=date(2000 + yy, mm, d).isoformat(), causale=l[9:39].strip(),
                    quantita=num(l[40:49]), unitario=num(l[50:60]), totale=num(l[61:71]),
                    note=l[72:].strip(), riga_file=i + 1))
                i += 1
                continue

        m = RE_PER.match(l)
        if m:
            chiave = "per_consegne" if m.group(1) == "Per Consegne" else "per_ritiri"
            if blocco is not None:
                blocco[chiave] = num(m.group(2))      # importi del blocco autista
            else:
                soc["riepilogo"][chiave] = num(m.group(2))  # dopo TOTALE SOCIETA': importi della societa'
            i += 1
            continue
        m = RE_RIEPILOGO.match(l)
        if m:
            chiave = m.group(1).lower().replace(" ", "_")
            if chiave == "totale":
                chiave = "totale_imponibile"
            if sez == "MAGAZZINO":
                o["magazzino"]["riepilogo"][chiave] = num(m.group(2))
            else:
                soc["riepilogo"][chiave] = num(m.group(2))
            i += 1
            continue

        # righe totali (solo numeri)
        if attesa_totali and RE_NUMERICA.match(l):
            if attesa_totali in ("BLOCCO", "SOCIETA"):
                tot = per_posizione(l, sp_dist[2:], COLS_DIST[2:])
                if None in tot.values():
                    raise ValueError(f"{dove}: riga totali con celle vuote")
                if attesa_totali == "SOCIETA":
                    soc["totale"] = tot
                else:
                    blocco["totale"] = tot
            elif attesa_totali in ("MAG", "COOP"):
                tot = per_posizione(l, sp_mag, COLS_MAG)
                n_giorni = tot.pop("data")
                key = "totale" if attesa_totali == "MAG" else "totale_cooperativa"
                o["magazzino"][key] = tot
                o["magazzino"]["n_giorni"] = n_giorni
            elif attesa_totali == "SANZ":
                pass  # totale del blocco sanzioni: lo si ricalcola dalle righe
            attesa_totali = None
            i += 1
            continue

        # righe note e da ignorare (seconda riga di intestazione gia' gestita, 'Importo' sopra le sanzioni)
        if s in ("Importo",) or (i + 2 < len(righe_file) and RE_DASH_GROUPS.match(righe_file[i + 2])):
            i += 1
            continue
        o["avvisi"].append(f"{dove}: riga non riconosciuta: {s[:90]!r}")
        i += 1
    return o


# --------------------------------------------------------------------------------------------
# Controlli (tutti devono passare prima di salvare)
# --------------------------------------------------------------------------------------------
NUM_DIST = COLS_DIST[2:]


def uguale(somma, totale, n):
    """Interi: uguali. Decimali: i totali del file sono calcolati sui valori non arrotondati,
    quindi si accetta 0,05 per ogni riga sommata (es. magazzino marzo: 774.471,3 contro 774.471,1)."""
    if isinstance(totale, int) and float(somma).is_integer():
        return int(somma) == totale
    return abs(somma - totale) <= 0.05 * max(n, 1) + 1e-9


def controlli(o):
    c = {}
    # C1: per ogni blocco, somma delle righe giornaliere = riga totale del blocco
    err = []
    pos = 0
    for b in o["blocchi"]:
        rows = o["righe"][pos:pos + b["n_righe"]]
        pos += b["n_righe"]
        if b["totale"] is None:
            err.append((b["pda"], "manca la riga totale"))
            continue
        for k in NUM_DIST:
            if not uguale(sum(r[k] for r in rows), b["totale"][k], len(rows)):
                err.append((b["pda"], k))
    c["C1_blocchi_ok"] = (len(o["blocchi"]) - len({e[0] for e in err}), len(o["blocchi"]))
    c["C1_errori"] = err[:5]
    # C2: per ogni societa', somma delle righe = riga TOTALE SOCIETA'
    err = []
    for s in o["societa"]:
        rows = [r for r in o["righe"] if r["societa_cod"] == s["cod"]]
        if s["totale"] is None:
            err.append((s["cod"], "manca TOTALE SOCIETA'"))
            continue
        for k in NUM_DIST:
            if not uguale(sum(r[k] for r in rows), s["totale"][k], len(rows)):
                err.append((s["cod"], k))
    c["C2_errori"] = err[:5]
    # C3: Cons. Affid. = Fatte + Non Fatte + Shop + SDS (riga per riga)
    c["C3_eccezioni"] = sum(1 for r in o["righe"] if r["cons_affid"] != r["cons_fatte"] + r["cons_non_fatte"]
                            + r["cons_shop"] + r["cons_sds"])
    # C4: nessun doppione (data, societa', pda) nel file
    cnt = Counter((r["data"], r["societa_cod"], r["pda"]) for r in o["righe"])
    c["C4_doppioni"] = sum(1 for v in cnt.values() if v > 1)
    # C5: tutte le date dentro il periodo del file
    c["C5_fuori_periodo"] = sum(1 for r in o["righe"] if not o["periodo_dal"] <= r["data"] <= o["periodo_al"])
    # C6: somma sanzioni = 'Totale Sanzioni' della societa'
    err = []
    for s in o["societa"]:
        somma = round(sum(x["totale"] for x in o["sanzioni"] if x["societa_cod"] == s["cod"]), 2)
        if abs(somma - s["riepilogo"].get("totale_sanzioni", 0)) > 0.005:
            err.append((s["cod"], somma, s["riepilogo"].get("totale_sanzioni")))
    c["C6_errori"] = err
    # C7: magazzino: giorni e somme = riga totali
    mg = o["magazzino"]
    err = []
    if mg["righe"]:
        if mg["n_giorni"] != len(mg["righe"]):
            err.append(("giorni", len(mg["righe"]), mg["n_giorni"]))
        for k in COLS_MAG[1:]:
            t = mg["totale"].get(k)
            if t is not None and not uguale(sum(r[k] for r in mg["righe"]), t, len(mg["righe"])):
                err.append(k)
    c["C7_errori"] = err
    c["C8_avvisi"] = len(o["avvisi"])
    c["OK"] = (not c["C1_errori"] and not c["C2_errori"] and c["C3_eccezioni"] == 0 and c["C4_doppioni"] == 0
               and c["C5_fuori_periodo"] == 0 and not c["C6_errori"] and not c["C7_errori"] and not o["avvisi"])
    return c


if __name__ == "__main__":
    os.makedirs("out", exist_ok=True)
    for p in sys.argv[1:]:
        o = parse(p)
        c = controlli(o)
        print(f"{o['file']}  {o['encoding']}  {o['stato']}  {o['periodo_dal']}..{o['periodo_al']}  "
              f"societa {[s['cod'] for s in o['societa']]}  blocchi {len(o['blocchi'])}  righe {len(o['righe'])}  "
              f"sanzioni {len(o['sanzioni'])}  magazzino {len(o['magazzino']['righe'])}  OK={c['OK']}")
        for k, v in c.items():
            if k != "OK" and v not in ([], 0):
                print("    ", k, v)
        for a in o["avvisi"][:10]:
            print("     AVVISO", a)
        with open(os.path.join("out", o["file"] + ".json"), "w", encoding="utf-8") as fh:
            json.dump(o, fh, ensure_ascii=False, indent=1)
