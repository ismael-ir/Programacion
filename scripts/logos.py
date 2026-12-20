"""Escudos de equipos y logos de competiciones para la guía.

Fuentes (sin claves ni registro):
  1. ESPN (lista de equipos de las ligas principales, con escudo).
  2. Wikidata / Wikimedia Commons (propiedad P154 «logo») para el resto.

Resultado: data/logos.json  ->  {"teams": {"<deporte>|<equipo>": url}, "comps": {"<competición>": url}}
Las búsquedas se guardan en data/logos-cache.json para no repetirlas en cada ejecución.
Las claves se calculan igual que en app.js (sportOf / logoKey).
"""
import json, os, re, time, unicodedata, urllib.parse, urllib.request
from datetime import datetime, timezone

UA = "guia-tv-pwa/1.0 (https://github.com/ismael-ir/mplusydazn)"
MAX_WIKIDATA = 350          # búsquedas nuevas por ejecución (el resto, en la siguiente)
TIME_BUDGET = 15 * 60       # segundos como máximo para este paso
RETRY_MISS_DAYS = 14

# ---------- Normalización (idéntica a app.js) ----------
def norm(s):
    s = unicodedata.normalize("NFD", s or "")
    return "".join(c for c in s if unicodedata.category(c) != "Mn").lower()

CLUB = {"fc", "cf", "cd", "rcd", "ud", "sd", "ca", "rc", "club", "sad", "ac", "afc", "sc", "bc", "ssc", "as", "de", "del", "la", "el"}

def logo_key(name):
    w = re.sub(r"[^a-z0-9ñ ]", " ", norm(name)).split()
    return " ".join(x for x in w if x not in CLUB)

# ---------- Mismo análisis de títulos que app.js (view / sportOf) ----------
ROUND = re.compile(r"(jornada|ronda|grupo|fase|final|semifinal|cuartos|octavos|dieciseisavos|playoff|play-off|enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre|gp|gran premio|carrera|etapa|partido|semana|week|d[ií]a)", re.I)
COMPRE = re.compile(r"^(LALIGA|Premier|Liga|NBA|NFL|NHL|MLB|Euroliga|Eurocup|Copa|Champions|Europa League|Conference|Bundesliga|Serie A|Ligue|Mundial|Fórmula|MotoGP|ACB|Supercopa|Primera|Segunda|Saudi|Eredivisie|ATP|WTA|PGA|LIV|DP World|Roland|Wimbledon|US Open|Open)", re.I)
SPORTY = re.compile(r"deport|f[uú]tbol|balon|baloncesto|tenis|golf|motor|rugby|hockey|ciclismo|f[oó]rmula|motociclismo|nfl|nba|esqu|atletismo|boxeo|snooker|dardos|p[aá]del|voleibol|balonmano|f[uú]tbol americano|mma|lucha", re.I)
SEASON = re.compile(r"\s+T\d+(/\d+)?(\s*E\d+)?\s*$|\s+E\d+\s*$")
INDIVIDUAL = re.compile(r"tenis|golf|snooker|boxeo|mma|lucha|p[aá]del|atletismo|ciclismo|esqu[ií]|nataci[oó]n|dardos|ajedrez|motociclismo|f[oó]rmula", re.I)
GENERIC = re.compile(r"^(deporte|deportes|programa deportes|otros deportes|sin clasificar|deporte extremo)?$", re.I)

def view(title, genre):
    raw = re.sub(r"^DIRECTO\s+", "", title, flags=re.I)
    parts = [SEASON.sub("", x).strip() for x in raw.split(" · ")]
    left, right = parts[0], " · ".join(parts[1:])
    t, comp = left, ""
    mL = re.match(r"^([^:]{2,40}):\s+(.+)$", left)
    mR = re.match(r"^([^:]{2,40}):\s+(.+)$", right)
    if mL and right and ROUND.search(mL.group(1)):
        t, comp = mL.group(2), right
    elif mR and ROUND.search(mR.group(1)):
        t, comp = mR.group(2), left
    elif right and COMPRE.search(right):
        comp = right
    comp = re.sub(r"^(res[uú]menes|resumen)\s+", "", comp, flags=re.I).strip()
    sporty = bool(comp) or bool(SPORTY.search(genre or ""))
    teams = [x.strip() for x in re.split(r"\s+(?:-|@|vs\.?)\s+", t, flags=re.I)] if sporty else []
    teams = [x for x in teams if 1 < len(x) < 40]
    if len(teams) != 2:
        teams = []
    return teams, comp, sporty

def sport_of(genre, ch_name, comp, raw):
    g = (genre or "").strip()
    if not GENERIC.match(g):
        return g[:1].upper() + g[1:]
    h = f"{ch_name} {comp} {raw}"
    for rx, sp in [(r"baloncesto|nba|acb|euroliga|eurocup|liga endesa", "Baloncesto"), (r"f[oó]rmula|\bf1\b", "Fórmula 1"),
                   (r"motogp|moto2|moto3", "Motociclismo"), (r"golf|pga|liv", "Golf"), (r"tenis|atp|wta", "Tenis"),
                   (r"nfl", "Fútbol americano"), (r"laliga|premier|liga|copa|champions|federaci|bundesliga|serie a|ligue", "Fútbol")]:
        if re.search(rx, h, re.I):
            return sp
    return "Deporte"

def team_valid(name):
    return 2 <= len(name) <= 45 and not re.match(r"^\d", name) and ":" not in name

# ---------- ESPN ----------
ESPN = [  # (deporte en la guía, ruta ESPN, liga para el logo)
    ("futbol", "soccer/esp.1"), ("futbol", "soccer/esp.2"), ("futbol", "soccer/eng.1"), ("futbol", "soccer/eng.2"),
    ("futbol", "soccer/ita.1"), ("futbol", "soccer/ger.1"), ("futbol", "soccer/fra.1"), ("futbol", "soccer/por.1"),
    ("futbol", "soccer/ned.1"), ("futbol", "soccer/ksa.1"), ("futbol", "soccer/tur.1"), ("futbol", "soccer/sco.1"),
    ("futbol", "soccer/bel.1"), ("futbol", "soccer/arg.1"), ("futbol", "soccer/bra.1"), ("futbol", "soccer/usa.1"),
    ("futbol", "soccer/mex.1"), ("futbol", "soccer/uefa.champions"), ("futbol", "soccer/uefa.europa"),
    ("futbol", "soccer/uefa.europa.conf"), ("futbol", "soccer/esp.copa_del_rey"),
    ("baloncesto", "basketball/nba"), ("futbol americano", "football/nfl"), ("hockey hielo", "hockey/nhl"),
]
SPORT_FAMILY = {"futbol": "futbol", "futbol sala": "futbol", "futbol 7": "futbol", "baloncesto": "baloncesto",
                "futbol americano": "futbol americano", "hockey hielo": "hockey hielo", "hockey": "hockey hielo"}

COMP_ESPN = [  # competición de la guía -> liga ESPN (su logo)
    (r"laliga ea|^laliga$|dazn laliga|primera divisi", "esp.1"),
    (r"hypermotion|segunda divisi", "esp.2"),
    (r"^premier league", "eng.1"),
    (r"champions league|liga de campeones", "uefa.champions"),
    (r"europa league", "uefa.europa"),
    (r"conference league", "uefa.europa.conf"),
    (r"serie a", "ita.1"), (r"bundesliga", "ger.1"), (r"ligue 1", "fra.1"),
    (r"saud", "ksa.1"), (r"copa del rey", "esp.copa_del_rey"), (r"eredivisie", "ned.1"),
    (r"^nba\b", "nba"), (r"^nfl\b", "nfl"), (r"^nhl\b", "nhl"),
]
KNOWN_LEAGUE_IDS = {"esp.1": "15", "eng.1": "23", "ita.1": "12", "ger.1": "10", "fra.1": "9", "uefa.champions": "2",
                    "uefa.europa": "2310", "uefa.europa.conf": "20296", "esp.copa_del_rey": "80"}

def league_logo(slug, ids):
    if slug in ("nba", "nfl", "nhl"):
        return f"https://a.espncdn.com/i/teamlogos/leagues/500/{slug}.png"
    lid = ids.get(slug) or KNOWN_LEAGUE_IDS.get(slug)
    return f"https://a.espncdn.com/i/leaguelogos/soccer/500/{lid}.png" if lid else ""

def get_json(url, timeout=25):
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "application/json"})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return json.loads(r.read().decode("utf-8"))

def fetch_espn():
    teams, leagues = [], {}
    for sport, path in ESPN:
        try:
            d = get_json(f"https://site.api.espn.com/apis/site/v2/sports/{path}/teams?limit=500")
            lg = d["sports"][0]["leagues"][0]
            leagues[path.split("/")[1]] = str(lg.get("id", ""))
            for t in d["sports"][0]["leagues"][0]["teams"]:
                t = t.get("team", t)
                logos = t.get("logos") or []
                if not logos:
                    continue
                names = {t.get(k, "") for k in ("displayName", "shortDisplayName", "name", "location", "nickname")}
                keys = sorted({logo_key(n) for n in names if n and len(logo_key(n)) >= 3})
                teams.append({"s": sport, "k": keys, "u": logos[0]["href"]})
        except Exception as e:
            print("ESPN", path, "->", e)
        time.sleep(0.3)
    return teams, leagues

EXCLUDE_EXTRA = {"b", "c", "ii", "castilla", "juvenil", "femenino", "fem", "sub", "u19", "u21", "u23", "promesas", "atletic", "academy", "reserves", "women", "w"}

def match_espn(key, sport, espn):
    fam = SPORT_FAMILY.get(sport)
    if not fam:
        return None
    best = None
    for t in espn:
        if t["s"] != fam:
            continue
        for k in t["k"]:
            if k == key:
                return t["u"]
            # «espanyol barcelona» empieza por «espanyol»; pero «real madrid castilla» no vale para «real madrid»
            if len(k) >= 5 and key.startswith(k + " "):
                extra = key[len(k) + 1:].split()
                if len(extra) <= 2 and not set(extra) & EXCLUDE_EXTRA:
                    best = best or t["u"]
    return best

# ---------- Wikidata ----------
TEAM_DESC = re.compile(r"club|equipo|team|f[uú]tbol|football|soccer|baloncesto|basket|sport|deport", re.I)
COMP_DESC = re.compile(r"liga|league|competici|competition|torneo|tournament|campeonato|championship|copa|cup|serie|temporada|season|rally|grand prix|gran premio", re.I)

def wikidata_logo(query, kind):
    s = get_json("https://www.wikidata.org/w/api.php?" + urllib.parse.urlencode({
        "action": "wbsearchentities", "search": query, "language": "es", "uselang": "es", "type": "item", "limit": 6, "format": "json"}))
    ids = [r["id"] for r in s.get("search", [])]
    if not ids:
        return ""
    e = get_json("https://www.wikidata.org/w/api.php?" + urllib.parse.urlencode({
        "action": "wbgetentities", "ids": "|".join(ids), "props": "claims|descriptions", "languages": "es|en", "format": "json"}))
    rx = TEAM_DESC if kind == "team" else COMP_DESC
    for qid in ids:
        ent = e.get("entities", {}).get(qid, {})
        desc = " ".join(v.get("value", "") for v in ent.get("descriptions", {}).values())
        if not rx.search(desc):
            continue
        for c in ent.get("claims", {}).get("P154", []):
            f = c.get("mainsnak", {}).get("datavalue", {}).get("value")
            if f:
                return "https://commons.wikimedia.org/wiki/Special:FilePath/" + urllib.parse.quote(f.replace(" ", "_")) + "?width=120"
    return ""

# ---------- Paso principal ----------
def build(programmes, channel_names, out_dir):
    """programmes: iterable de (titulo, genero, nombre_canal)."""
    t0 = time.time()
    cache_path = os.path.join(out_dir, "logos-cache.json")
    try:
        cache = json.load(open(cache_path, encoding="utf-8"))
    except Exception:
        cache = {}
    cache.setdefault("wd", {})
    today = datetime.now(timezone.utc).date().isoformat()

    # Entidades presentes en la guía
    teams, comps = {}, {}
    for title, genre, ch in programmes:
        tms, comp, sporty = view(title, genre)
        if not sporty:
            continue
        sp = sport_of(genre, ch, comp, title)
        indiv = INDIVIDUAL.search(f"{genre} {comp}")
        if not indiv:
            for t in tms:
                if team_valid(t):
                    teams.setdefault(f"{norm(sp)}|{logo_key(t)}", (t, norm(sp)))
        if comp and team_valid(comp):
            comps.setdefault(logo_key(comp), comp)

    # ESPN (se refresca una vez por semana)
    espn = cache.get("espn")
    if not espn or (datetime.fromisoformat(espn["d"]).date() - datetime.now(timezone.utc).date()).days < -7:
        got, lids = fetch_espn()
        if got:
            espn = {"d": datetime.now(timezone.utc).isoformat(), "t": got, "l": lids}
            cache["espn"] = espn
    espn_teams = (espn or {}).get("t", [])
    league_ids = (espn or {}).get("l", {})

    out_t, out_c, looked = {}, {}, 0

    def wd(query, kind):
        nonlocal looked
        hit = cache["wd"].get(kind + "|" + query)
        if hit and (hit["u"] or (datetime.fromisoformat(hit["d"]) - datetime.fromisoformat(today)).days > -RETRY_MISS_DAYS):
            return hit["u"]
        if looked >= MAX_WIKIDATA or time.time() - t0 > TIME_BUDGET:
            return hit["u"] if hit else ""
        looked += 1
        try:
            u = wikidata_logo(query, kind)
        except Exception as e:
            print("Wikidata", query, "->", e)
            return hit["u"] if hit else ""
        cache["wd"][kind + "|" + query] = {"u": u, "d": today}
        time.sleep(0.15)
        return u

    for key, (name, sp) in sorted(teams.items()):
        u = match_espn(logo_key(name), sp, espn_teams)
        if not u:
            hint = {"baloncesto": " baloncesto", "balonmano": " balonmano", "futbol americano": "", "rugby": " rugby"}.get(sp, "")
            u = wd(name + hint, "team") or (wd(name, "team") if hint else "")
        if u:
            out_t[key] = u
    for key, name in sorted(comps.items()):
        slug = next((sl for rx, sl in COMP_ESPN if re.search(rx, norm(name))), "")
        u = league_logo(slug, league_ids) if slug else ""
        if not u:
            u = wd(name, "comp")
        if u:
            out_c[key] = u

    with open(cache_path, "w", encoding="utf-8") as f:
        json.dump(cache, f, ensure_ascii=False, separators=(",", ":"))
    with open(os.path.join(out_dir, "logos.json"), "w", encoding="utf-8") as f:
        json.dump({"teams": out_t, "comps": out_c}, f, ensure_ascii=False, separators=(",", ":"))
    print(f"Logos: {len(out_t)}/{len(teams)} equipos, {len(out_c)}/{len(comps)} competiciones · {looked} búsquedas nuevas en Wikidata")
