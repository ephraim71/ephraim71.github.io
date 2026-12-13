"""Add the 'future' projection to pangaea.json.

Each piece of land is split along today's plate boundaries (PB2002, Bird 2003,
GeoJSON from github.com/fraxen/tectonicplates, ODC-By 1.0) and tagged with the
plate it sits on today. The app then moves each plate forward at its present-day
speed and direction from NNR-MORVEL56 (Argus, Gordon & DeMets 2011, G3 12 Q11001).

Small plates from Bird (2003) are folded into the large plate around them: their
fast spin is real today but cannot be carried forward for tens of millions of years.

usage: python future.py --plates PB2002_plates.json --json ../pangaea.json
"""
import argparse, json
from shapely.geometry import shape, Polygon, Point, MultiPolygon
from shapely.ops import unary_union
from shapely.validation import make_valid
from shapely import STRtree

MAX_MYR = 50  # how far ahead the app projects

# NNR-MORVEL56, Table 1 (Argus et al. 2011): pole latitude, longitude, degrees per Myr
NNR = {
    'AM': (63.17, -122.82, 0.297), 'AN': (65.42, -118.11, 0.250), 'AR': (48.88, -8.49, 0.559),
    'AU': (33.86, 37.94, 0.632), 'CA': (35.20, -92.62, 0.286), 'CO': (26.93, -124.31, 1.198),
    'EU': (48.85, -106.50, 0.223), 'IN': (50.37, -3.29, 0.544), 'JF': (-38.31, 60.04, 0.951),
    'NZ': (46.23, -101.06, 0.696), 'NA': (-4.85, -80.64, 0.209), 'AF': (47.68, -68.44, 0.292),
    'PA': (-63.58, 114.70, 0.651), 'PS': (-46.02, -31.36, 0.910), 'SC': (22.52, -106.15, 0.146),
    'SO': (49.95, -84.52, 0.339), 'SA': (-22.62, -112.83, 0.109), 'SU': (50.06, -95.02, 0.337),
    'YA': (63.03, -116.62, 0.334),
}
# PB2002 plate code -> plate it is carried on (AF is Nubia in MORVEL; SO is Somalia)
FOLD = {
    'AP': 'SA', 'ND': 'SA', 'AS': 'EU', 'AT': 'EU', 'BR': 'PA', 'CL': 'PA', 'EA': 'PA', 'FT': 'PA',
    'MN': 'PA', 'NI': 'PA', 'NB': 'PA', 'RI': 'PA', 'BS': 'SU', 'BU': 'SU', 'MS': 'SU',
    'BH': 'AU', 'CR': 'AU', 'KE': 'AU', 'MO': 'AU', 'NH': 'AU', 'SS': 'AU', 'SB': 'AU', 'TI': 'AU',
    'TO': 'AU', 'WL': 'AU', 'GP': 'NZ', 'JZ': 'AN', 'SL': 'AN', 'SW': 'SC', 'MA': 'PS',
    'OK': 'NA', 'ON': 'YA', 'PM': 'CA',
}
# Beyond MAX_MYR the app shows an illustration, not data: the "Somalaya" thought experiment of
# van Hinsbergen & Schouten (2021, American Journal of Science 321(6), 955-1031), in which Somalia and
# Madagascar cross the Indian Ocean and collide with India's west coast about 200 Myr from now.
# The paper has no data files, so the path is set by hand: from where the projection leaves it at MAX_MYR, the
# Somali plate is carried along the great circle that takes Mogadishu toward Kochi (both at their MAX_MYR
# positions), by ILLUS_DEG degrees, the point where Somalia's coast is up against India's west coast.
# Every other plate is held where the projection leaves it at MAX_MYR.
ILLUS_TO = 200
ILLUS_FROM, ILLUS_TOWARD, ILLUS_DEG = (45.34, 2.05), (76.27, 9.93), 30  # Mogadishu (Somali plate), Kochi (India)
MIN_PART = 0.002  # square degrees; smaller split-off slivers are dropped

def vec(lon, lat):
    import math
    a, b = math.radians(lon), math.radians(lat)
    return [math.cos(b)*math.cos(a), math.cos(b)*math.sin(a), math.sin(b)]

def qpole(code, t):
    import math
    la, lo, w = NNR[code]; h = math.radians(w*t)/2; v = vec(lo, la)
    return [math.cos(h)] + [math.sin(h)*x for x in v]

def qrot(q, v):
    import numpy as np
    w, u = q[0], np.array(q[1:]); v = np.array(v); t = 2*np.cross(u, v)
    return v + w*t + np.cross(u, t)

def illustration():
    """Rotation (unit quaternion) taking the Somali plate from its MAX_MYR position to the collision."""
    import numpy as np
    p = np.array(qrot(qpole('SO', MAX_MYR), vec(*ILLUS_FROM))); t = np.array(qrot(qpole('IN', MAX_MYR), vec(*ILLUS_TOWARD)))
    ax = np.cross(p, t); ax /= np.linalg.norm(ax); h = np.radians(ILLUS_DEG)/2
    return [round(float(x), 6) for x in [np.cos(h), *(np.sin(h)*ax)]]

def load_plates(path):
    G = json.load(open(path))
    parts = {}
    for f in G['features']:
        c = f['properties']['Code']; c = FOLD.get(c, c)
        assert c in NNR, c
        parts.setdefault(c, []).append(make_valid(shape(f['geometry'])))
    codes = sorted(parts)
    geoms = [unary_union(parts[c]).buffer(0) for c in codes]
    return codes, geoms, STRtree(geoms)

def r2(x): return round(x, 2)

def polys(g):
    if g.is_empty: return []
    if isinstance(g, Polygon): return [g]
    if isinstance(g, MultiPolygon): return list(g.geoms)
    return [p for x in getattr(g, 'geoms', []) for p in polys(x)]

def plate_at(lon, lat, codes, geoms, tree):
    pt = Point(lon, lat)
    for i in tree.query(pt):
        if geoms[i].covers(pt): return codes[i]
    i = tree.nearest(pt); return codes[i]

def split(piece, codes, geoms, tree):
    r = piece['r']; lons = [p[0] for p in r]
    poly = Polygon(r)
    cen = poly.representative_point() if poly.is_valid else Point(sum(lons)/len(lons), sum(p[1] for p in r)/len(r))
    if max(lons) - min(lons) > 180 or len(r) < 4:
        return [dict(piece, f=plate_at(cen.x, cen.y, codes, geoms, tree))]
    poly = make_valid(poly)
    hits = []
    for i in tree.query(poly):
        g = poly.intersection(geoms[i])
        if g.area > 0: hits.append((g.area, codes[i], g))
    if not hits:
        return [dict(piece, f=plate_at(cen.x, cen.y, codes, geoms, tree))]
    hits.sort(key=lambda h: -h[0])
    total = sum(h[0] for h in hits)
    if len(hits) == 1 or hits[0][0] > 0.995*total or total < MIN_PART*5:
        return [dict(piece, f=hits[0][1])]
    out = []
    for a, c, g in hits:
        for p in polys(g):
            if p.area < MIN_PART: continue
            ring = [[r2(x), r2(y)] for x, y in p.exterior.coords]
            ring = [q for i, q in enumerate(ring) if i == 0 or q != ring[i-1]]
            if len(ring) >= 4: out.append({'p': piece['p'], 'a': piece['a'], 'r': ring, 'f': c})
    return out or [dict(piece, f=hits[0][1])]

def main():
    ap = argparse.ArgumentParser(); ap.add_argument('--plates', required=True); ap.add_argument('--json', required=True)
    a = ap.parse_args()
    codes, geoms, tree = load_plates(a.plates)
    D = json.load(open(a.json))
    if 'future' in D:  # already split: only refresh the plate rates and the illustration
        D['future'] = {'max': MAX_MYR, 'plates': {c: list(NNR[c]) for c in codes},
                       'illus': {'to': ILLUS_TO, 'plate': 'SO', 'q': illustration()}}
        json.dump(D, open(a.json, 'w'), separators=(',', ':')); print('refreshed future'); return
    for c in D['countries']:
        c['k'] = [q for k in c['k'] for q in split({x: k[x] for x in ('p', 'a', 'r')}, codes, geoms, tree)]
    D['crust'] = [q for k in D['crust'] for q in split({x: k[x] for x in ('p', 'a', 'r')}, codes, geoms, tree)]
    for m in D['mountains']:
        m['pts'] = [p[:3] + [plate_at(p[0], p[1], codes, geoms, tree)] for p in m['pts']]
    for f in D['fossils']:
        f['sites'] = [s[:4] + [plate_at(s[0], s[1], codes, geoms, tree)] for s in f['sites']]
    D['future'] = {'max': MAX_MYR, 'plates': {c: list(NNR[c]) for c in codes},
                   'illus': {'to': ILLUS_TO, 'plate': 'SO', 'q': illustration()}}
    json.dump(D, open(a.json, 'w'), separators=(',', ':'))
    print('countries pieces', sum(len(c['k']) for c in D['countries']), 'crust', len(D['crust']), 'plates', codes)

if __name__ == '__main__':
    main()
