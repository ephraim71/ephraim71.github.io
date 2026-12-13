"""Build pangaea.json, the data file the map loads.

Inputs (download them first, see build/README.md):
  --model      folder with the Zahirovic et al. (2022) plate model
               (CombinedRotations.rot and static_polygons.shp)
  --atlas      countries-50m.json from the world-atlas 2.0.2 npm package
  --countries  countries.json from the world-countries 5.1.0 npm package
  --features   features.json in this folder (mountain belts and fossils)
  --out        where to write pangaea.json (default: ../pangaea.json)
  --rotations-only
               keep the shapes in the existing --out file and only recompute the
               time steps and plate rotations (use after changing TMAX)
"""
import argparse, json, math, os
import pygplates
from shapely.geometry import Polygon
from shapely.validation import make_valid

HERE = os.path.dirname(os.path.abspath(__file__))
ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
ap.add_argument('--model', required=True)
ap.add_argument('--atlas')
ap.add_argument('--countries')
ap.add_argument('--features', default=os.path.join(HERE, 'features.json'))
ap.add_argument('--out', default=os.path.join(HERE, '..', 'pangaea.json'))
ap.add_argument('--rotations-only', action='store_true')
args = ap.parse_args()
if not args.rotations_only and not (args.atlas and args.countries):
    ap.error('--atlas and --countries are needed unless --rotations-only is given')

rot = pygplates.RotationModel(os.path.join(args.model, 'CombinedRotations.rot'))
static = pygplates.FeatureCollection(os.path.join(args.model, 'static_polygons.shp'))
# The Zahirovic et al. (2022) model runs from 410 million years ago to today.
TMAX, STEP = 410, 5
TIMES = list(range(0, TMAX + 1, STEP))

# ---------- rotations as quaternions ----------
def quat(r):
    lat, lon, ang = r.get_lat_lon_euler_pole_and_angle_degrees()
    a = math.radians(ang) / 2
    la, lo = math.radians(lat), math.radians(lon)
    w, s = math.cos(a), math.sin(a)
    x, y, z = s * math.cos(la) * math.cos(lo), s * math.cos(la) * math.sin(lo), s * math.sin(la)
    return [round(w, 4), round(x, 4), round(y, 4), round(z, 4)]

def rotations(plate_ids):
    out = {}
    for p in sorted(plate_ids):
        arr = []
        for t in TIMES:
            r = rot.get_rotation(float(t), int(p), use_identity_for_missing_plate_ids=False)
            # a plate with no rotation this far back keeps its oldest known position
            # (its land is hidden by then anyway, because the land is younger than that)
            arr.append(quat(r) if r is not None else (arr[-1] if arr else [1.0, 0.0, 0.0, 0.0]))
        out[str(p)] = arr
    return out

if args.rotations_only:
    out = json.load(open(args.out, encoding='utf-8'))
    out['times'] = TIMES
    out['rot'] = rotations(int(p) for p in out['rot'])
    with open(args.out, 'w', encoding='utf-8') as fh:
        json.dump(out, fh, separators=(',', ':'), ensure_ascii=False)
    print('wrote', args.out, os.path.getsize(args.out), 'bytes')
    raise SystemExit

partitioner = pygplates.PlatePartitioner(static, rot)

# ---------- topojson decode ----------
topo = json.load(open(args.atlas))
sc, tr = topo['transform']['scale'], topo['transform']['translate']
arcs = []
for a in topo['arcs']:
    x = y = 0; pts = []
    for dx, dy in a:
        x += dx; y += dy
        pts.append((x * sc[0] + tr[0], y * sc[1] + tr[1]))
    arcs.append(pts)

def ring(idx):
    out = []
    for i in idx:
        pts = arcs[i] if i >= 0 else arcs[~i][::-1]
        out.extend(pts if not out else pts[1:])
    return out

meta = {c['ccn3']: c for c in json.load(open(args.countries, encoding='utf-8')) if c.get('ccn3')}
REGION = {'Africa': 'af', 'Europe': 'eu', 'Asia': 'as', 'Oceania': 'oc', 'Antarctic': 'an'}

def region(cid, name):
    m = meta.get(cid)
    if name in ('Antarctica', 'Fr. S. Antarctic Lands', 'Heard I. and McDonald Is.'): return 'an'
    if name in ('Kosovo', 'N. Cyprus'): return 'eu' if name == 'Kosovo' else 'as'
    if name == 'Somaliland': return 'af'
    if name in ('Indian Ocean Ter.', 'Ashmore and Cartier Is.'): return 'oc'
    if not m: return 'xx'
    r = m['region']
    if r == 'Americas':
        return 'sa' if m.get('subregion') == 'South America' else 'na'
    return REGION.get(r, 'xx')

def q(v): return round(v, 2)

pids = set()
countries = []
for g in topo['objects']['countries']['geometries']:
    name = g['properties']['name']; cid = g.get('id')
    if g['type'] == 'Polygon': polys = [g['arcs']]
    elif g['type'] == 'MultiPolygon': polys = g['arcs']
    else: continue
    pieces = []
    for p in polys:
        shp = Polygon(ring(p[0]))
        if shp.area < 0.002: continue
        s = shp.simplify(0.04, preserve_topology=True)
        if s.is_empty or len(s.exterior.coords) < 4: continue
        coords = list(s.exterior.coords)[:-1]
        try:
            poly = pygplates.PolygonOnSphere([(la, lo) for lo, la in coords])
        except Exception as e:
            print('skip', name, e); continue
        inside, outside = [], []
        partitioner.partition_geometry(poly, inside, outside)
        for part_poly, geoms in inside:
            f = part_poly.get_feature()
            pid = f.get_reconstruction_plate_id()
            age = f.get_valid_time()[0]
            for gg in geoms:
                pts = gg.to_lat_lon_list()
                if len(pts) < 3: continue
                pieces.append({'p': pid, 'a': None if math.isinf(age) else round(age, 1),
                               'r': [[q(lo), q(la)] for la, lo in pts]})
                pids.add(pid)
        for gg in outside:
            pts = gg.to_lat_lon_list()
            if len(pts) >= 3:
                pieces.append({'p': 0, 'a': None, 'r': [[q(lo), q(la)] for la, lo in pts]})
    if pieces:
        countries.append({'n': name, 'c': region(cid, name), 'k': pieces})
print('countries', len(countries), 'pieces', sum(len(c['k']) for c in countries))

# ---------- continental crust underlay ----------
crust = []
for f in static:
    if str(f.get_feature_type()) == 'gpml:Basin': continue
    pid = f.get_reconstruction_plate_id(); age = f.get_valid_time()[0]
    for geom in f.get_geometries():
        lonlat = [(lo, la) for la, lo in geom.to_lat_lon_list()]
        # polygons that cross the antimeridian are thinned, not simplified (planar simplify is unsafe there)
        if max(x for x, _ in lonlat) - min(x for x, _ in lonlat) > 300:
            crust.append({'p': pid, 'a': None if math.isinf(age) else round(age, 1), 'r': [[q(x), q(y)] for x, y in lonlat[::3]]})
            pids.add(pid); continue
        s = Polygon(lonlat)
        if not s.is_valid: s = make_valid(s)
        s = s.simplify(0.12, preserve_topology=True)
        geoms = [s] if s.geom_type == 'Polygon' else [x for x in getattr(s, 'geoms', []) if x.geom_type == 'Polygon']
        for gg in geoms:
            if gg.area < 0.01: continue
            c = list(gg.exterior.coords)[:-1]
            crust.append({'p': pid, 'a': None if math.isinf(age) else round(age, 1), 'r': [[q(x), q(y)] for x, y in c]})
            pids.add(pid)
print('crust', len(crust))

# ---------- points: assign plate id ----------
def pid_at(lat, lon):
    pp = partitioner.partition_point(pygplates.PointOnSphere(lat, lon))
    if pp is None: return 0
    return pp.get_feature().get_reconstruction_plate_id()

def line(pts):
    out = []
    for lat, lon in pts:
        p = pid_at(lat, lon); pids.add(p)
        out.append([lon, lat, p])
    return out

extra = json.load(open(args.features, encoding='utf-8'))
mountains = [{**m, 'pts': line(m['pts'])} for m in extra['mountains']]
fossils = []
for f in extra['fossils']:
    sites = []
    for lat, lon, label in f['sites']:
        p = pid_at(lat, lon); pids.add(p)
        sites.append([lon, lat, p, label])
    fossils.append({**f, 'sites': sites})

out = {'times': TIMES, 'rot': rotations(pids), 'countries': countries, 'crust': crust,
       'mountains': mountains, 'fossils': fossils, 'labels': extra.get('labels', []),
       'mgroups': extra.get('mgroups', {})}
with open(args.out, 'w', encoding='utf-8') as fh:
    json.dump(out, fh, separators=(',', ':'), ensure_ascii=False)
print('wrote', args.out, os.path.getsize(args.out), 'bytes')
