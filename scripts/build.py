#!/usr/bin/env python3
"""Descarga la guía XMLTV pública de EPG dobleM, se queda con los canales de
Movistar Plus+ y DAZN España (channels.py) y genera JSON ligeros por día en
/data para la PWA.

Uso:  python3 scripts/build.py [ruta_xml_local_opcional]
Solo usa la librería estándar de Python 3.9+.
"""
import gzip, json, os, re, sys, urllib.request
import xml.etree.ElementTree as ET
from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo

sys.path.insert(0, os.path.dirname(__file__))
from channels import CHANNELS
import logos

SOURCE = "https://raw.githubusercontent.com/davidmuma/EPG_dobleM/master/guiatv.xml"
TZ = ZoneInfo("Europe/Madrid")
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "data")
DAYS_BACK, DAYS_AHEAD = 1, 7
DESC_MAX = 260


def load_xml(path=None):
    if path:
        with open(path, "rb") as f:
            raw = f.read()
    else:
        req = urllib.request.Request(SOURCE, headers={"User-Agent": "guia-tv-pwa"})
        with urllib.request.urlopen(req, timeout=120) as r:
            raw = r.read()
    if raw[:2] == b"\x1f\x8b":
        raw = gzip.decompress(raw)
    return ET.fromstring(raw)


def parse_time(s):
    return datetime.strptime(s.strip(), "%Y%m%d%H%M%S %z")


EP_RE = re.compile(r"\s+T\d+\s*E\d+\s*$|\s+E\d+\s*$|\s+T\d+\s*$")


def parse_desc(text):
    """Primera línea: 'Género,Subgénero | año | +edad | *nota'. Resto: '· ...'."""
    if not text:
        return "", "", ""
    lines = [l.strip() for l in text.strip().splitlines() if l.strip()]
    genre, meta, synopsis = "", "", ""
    if lines and not lines[0].startswith("·"):
        head = lines.pop(0)
        parts = [p.strip() for p in head.split("|")]
        genre = parts[0].split(",")[-1].strip() if parts else ""
        extra = [p for p in parts[1:] if p and not p.startswith("*")]
        meta = " · ".join(extra)
    for l in lines:
        l = l.lstrip("·").strip()
        if not synopsis and not re.match(r"^(País|Dirección|Presenta|Productora|Reparto|Guion|Música|Fotografía)\s*:", l):
            synopsis = l
            break
    if len(synopsis) > DESC_MAX:
        synopsis = synopsis[: DESC_MAX - 1].rsplit(" ", 1)[0] + "…"
    return genre, meta, synopsis


def main():
    root = load_xml(sys.argv[1] if len(sys.argv) > 1 else None)
    wanted = {cid: i for i, (cid, *_rest) in enumerate(CHANNELS)}

    icons = {}
    for ch in root.iter("channel"):
        cid = ch.get("id")
        if cid in wanted and cid not in icons:
            ic = ch.find("icon")
            icons[cid] = ic.get("src") if ic is not None else ""

    today = datetime.now(TZ).date()
    first = today - timedelta(days=DAYS_BACK)
    last = today + timedelta(days=DAYS_AHEAD)
    days = {}  # 'YYYY-MM-DD' -> {channel_index: [prog,...]}
    for_logos = []  # (título, género, canal) para buscar escudos

    for p in root.iter("programme"):
        cid = p.get("channel")
        if cid not in wanted:
            continue
        try:
            start = parse_time(p.get("start")).astimezone(TZ)
            stop = parse_time(p.get("stop")).astimezone(TZ)
        except Exception:
            continue
        if stop <= start or (stop - start) > timedelta(hours=24):
            continue
        title = (p.findtext("title") or "").strip()
        if not title:
            continue
        genre, meta, syn = parse_desc(p.findtext("desc"))
        prog = [int(start.timestamp()), int(stop.timestamp()), title, genre, meta, syn]
        if first <= start.date() <= last:
            for_logos.append((title, genre, CHANNELS[wanted[cid]][1]))
        d = start.date()
        while d <= (stop - timedelta(seconds=1)).date():
            if first <= d <= last:
                days.setdefault(d.isoformat(), {}).setdefault(wanted[cid], []).append(prog)
            d += timedelta(days=1)

    os.makedirs(OUT, exist_ok=True)
    for f in os.listdir(OUT):
        if re.match(r"\d{4}-\d{2}-\d{2}\.json$", f):
            os.remove(os.path.join(OUT, f))

    present = set()
    day_list = []
    for day in sorted(days):
        progs = {}
        for idx, lst in days[day].items():
            lst.sort(key=lambda x: x[0])
            dedup, seen = [], set()
            for x in lst:
                if x[0] in seen:
                    continue
                seen.add(x[0])
                dedup.append(x)
            progs[str(idx)] = dedup
            present.add(idx)
        with open(os.path.join(OUT, f"{day}.json"), "w", encoding="utf-8") as f:
            json.dump({"d": day, "p": progs}, f, ensure_ascii=False, separators=(",", ":"))
        day_list.append(day)

    channels = [
        {"i": i, "id": cid, "n": name, "c": cat, "pl": plat, "ic": icons.get(cid, "")}
        for i, (cid, name, cat, plat) in enumerate(CHANNELS)
        if i in present
    ]
    meta = {
        "updated": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "days": day_list,
        "channels": channels,
    }
    with open(os.path.join(OUT, "index.json"), "w", encoding="utf-8") as f:
        json.dump(meta, f, ensure_ascii=False, separators=(",", ":"))

    # Escudos y logos (si falla, la guía se publica igual)
    try:
        logos.build(for_logos, None, OUT)
    except Exception as e:
        print("Logos: no se pudieron actualizar ->", e)

    missing = [c[0] for i, c in enumerate(CHANNELS) if i not in present]
    print(f"Canales con datos: {len(channels)}/{len(CHANNELS)} · días: {day_list}")
    if missing:
        print("Sin programación ahora mismo:", ", ".join(missing))


if __name__ == "__main__":
    main()
