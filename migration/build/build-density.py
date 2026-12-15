#!/usr/bin/env python3
"""Turn a gridded model of human population density into small image frames for the map.

Made for the human dispersal model output of Timmermann & Friedrich (2016, Nature,
doi:10.1038/nature19365), but it reads any netCDF file with a (time, lat, lon) variable,
or the sparse gzip JSON copy kept in ../data (see ../data/README.md).

  python3 build-density.py ../data/human_density_a.json.gz --min 0.01
  python3 build-density.py MODEL.nc --inspect          # show what is in the file
  python3 build-density.py MODEL.nc --var NAME --time-unit years --time-origin bp

Writes ../data/density/index.json and PNG strips of frames. Each frame is a 1-degree
grid of 360 x 180 cells, north up, starting at 180 W. A cell's grey level encodes
density on a log scale: level = 255 * log1p(v / s) / log1p(vmax / s), with s and vmax
saved in index.json so the page can label the colours. Frames are stacked 8 to a strip.

Needs numpy and Pillow, and netCDF4 for a .nc file.
"""
import argparse, gzip, json, math, os, sys
import numpy as np
from PIL import Image


def load_json(path):
    """The sparse JSON copy: frames of (idx, val), idx = lat_index * nlon + lon_index."""
    op = gzip.open if path.endswith('.gz') else open
    with op(path, 'rt') as fh:
        d = json.load(fh)
    nlat, nlon = d['nlat'], d['nlon']
    lat, lon = np.array(d['lat'], float), np.array(d['lon'], float)
    kya = np.array([f['mtime'] for f in d['frames']], float)

    def frame(i):
        f = np.zeros(nlat * nlon)
        fr = d['frames'][i]
        f[np.array(fr['idx'], int)] = np.array(fr['val'], float)
        f = f.reshape(nlat, nlon)
        f[~np.isfinite(f)] = 0.0
        f[f < 0] = 0.0
        return regrid_1deg(f, lat, lon)
    return d, kya, frame

LAT_NAMES = ('lat', 'latitude', 'y', 'nav_lat', 'LAT')
LON_NAMES = ('lon', 'longitude', 'x', 'nav_lon', 'LON')
TIME_NAMES = ('time', 'TIME', 'mtime', 't', 'age', 'year', 'years', 'kyr')


def find(ds, names):
    for n in names:
        if n in ds.variables:
            return n
    low = {k.lower(): k for k in ds.variables}
    for n in names:
        if n.lower() in low:
            return low[n.lower()]
    return None


def inspect(ds):
    print('Dimensions:')
    for k, d in ds.dimensions.items():
        print(f'  {k}: {len(d)}')
    print('Variables:')
    for k, v in ds.variables.items():
        attrs = {a: getattr(v, a) for a in v.ncattrs() if a in ('units', 'long_name', 'standard_name', 'calendar')}
        rng = ''
        if v.ndim == 1 and v.size < 1_000_000:
            a = np.asarray(v[:], dtype=float)
            rng = f'  [{np.nanmin(a):g} .. {np.nanmax(a):g}]'
        print(f'  {k}{v.dimensions} {v.dtype}{rng} {attrs}')
    print('Global attributes:')
    for a in ds.ncattrs():
        print(f'  {a}: {str(getattr(ds, a))[:200]}')


def to_kya(tv, unit, origin, start_kya):
    t = np.asarray(tv, dtype=float)
    if unit == 'kyr':
        t = t * 1000.0
    if origin == 'bp':          # years before present; may be stored negative
        return np.abs(t) / 1000.0
    if origin == 'ce':          # calendar years, negative = BCE; present = 2000 CE
        return (2000.0 - t) / 1000.0
    if origin == 'start':       # years since the start of the run
        return start_kya - (t - t.min()) / 1000.0
    raise ValueError(origin)


def regrid_1deg(field, lat, lon):
    """Nearest-cell sample of a lat/lon field onto a 360 x 180 grid, north up, from 180 W."""
    lon = ((np.asarray(lon, dtype=float) + 180.0) % 360.0) - 180.0
    lat = np.asarray(lat, dtype=float)
    out_lat = 89.5 - np.arange(180)
    out_lon = -179.5 + np.arange(360)
    li = np.abs(lat[None, :] - out_lat[:, None]).argmin(1)
    dl = np.abs(((lon[None, :] - out_lon[:, None]) + 180.0) % 360.0 - 180.0)
    lj = dl.argmin(1)
    return field[np.ix_(li, lj)]


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('nc')
    ap.add_argument('--inspect', action='store_true')
    ap.add_argument('--var', help='density variable name')
    ap.add_argument('--time-var')
    ap.add_argument('--time-unit', choices=('years', 'kyr'), default='years')
    ap.add_argument('--time-origin', choices=('bp', 'ce', 'start'), help='how the time axis counts')
    ap.add_argument('--start-kya', type=float, default=125.0, help='with --time-origin start')
    ap.add_argument('--step', type=float, default=1.0, help='frame spacing in thousands of years')
    ap.add_argument('--scale', type=float, default=1.0, help='s in the log encoding, in the file units')
    ap.add_argument('--vmax', type=float, help='top of the colour scale (default: 99.5th percentile)')
    ap.add_argument('--min', type=float, default=0.1, help='values below this are left empty')
    ap.add_argument('--units', default='people per 100 km²', help='label for the legend')
    ap.add_argument('--scenario', default='A', help='label, e.g. A (early exit) or B (late exit)')
    ap.add_argument('--out', default=os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'data', 'density'))
    a = ap.parse_args()

    if a.nc.endswith(('.json', '.json.gz')):
        d, kya, frame = load_json(a.nc)
        a.var = d.get('variable', a.var)
        print(f'{len(kya)} time steps, {kya.max():g} to {kya.min():g} thousand years ago')
        return write(a, kya, frame)

    try:
        from netCDF4 import Dataset
    except ImportError:
        sys.exit('netCDF4 is needed: python3 -m pip install netCDF4')
    ds = Dataset(a.nc)
    if a.inspect or not a.var or not a.time_origin:
        inspect(ds)
        if not a.inspect:
            print('\nGive --var and --time-origin after looking at the list above.')
        return

    v = ds.variables[a.var]
    tname = a.time_var or find(ds, TIME_NAMES)
    latn, lonn = find(ds, LAT_NAMES), find(ds, LON_NAMES)
    if not (tname and latn and lonn):
        sys.exit(f'could not find time/lat/lon (got {tname}, {latn}, {lonn}); pass --time-var')
    dims = list(v.dimensions)
    tdim = ds.variables[tname].dimensions[0]
    order = [dims.index(tdim), dims.index(ds.variables[latn].dimensions[0]), dims.index(ds.variables[lonn].dimensions[-1])]
    lat = ds.variables[latn][:]
    lon = ds.variables[lonn][:]
    if np.ndim(lat) != 1 or np.ndim(lon) != 1:
        sys.exit('2-D lat/lon grids are not handled yet')
    kya = to_kya(ds.variables[tname][:], a.time_unit, a.time_origin, a.start_kya)
    print(f'{len(kya)} time steps, {kya.max():g} to {kya.min():g} thousand years ago')

    def frame(i):
        idx = [slice(None)] * v.ndim
        idx[order[0]] = i
        f = np.ma.filled(np.ma.masked_invalid(v[tuple(idx)]).astype('f8'), 0.0)
        rest = [d for d in order[1:]]
        if rest[0] > rest[1]:
            f = f.T
        f[~np.isfinite(f)] = 0.0
        f[f < 0] = 0.0
        return regrid_1deg(f, lat, lon)
    return write(a, kya, frame)


def write(a, kya, frame):
    hi, lo = math.floor(kya.max() / a.step) * a.step, max(0.0, math.ceil(kya.min() / a.step) * a.step)
    targets = np.round(np.arange(hi, lo - 1e-9, -a.step), 4)
    frames = []
    for tk in targets:
        # average the source steps in this window, or take the nearest one
        w = np.where(np.abs(kya - tk) <= a.step / 2 + 1e-9)[0]
        if len(w) == 0:
            w = [int(np.abs(kya - tk).argmin())]
        frames.append(np.mean([frame(i) for i in w], axis=0))
    stack = np.array(frames)
    pos = stack[stack >= a.min]
    vmax = a.vmax or (float(np.percentile(pos, 99.5)) if pos.size else 1.0)
    enc = np.log1p(stack / a.scale) / math.log1p(vmax / a.scale) * 255.0
    enc[stack < a.min] = 0
    enc = np.clip(np.round(enc), 0, 255).astype(np.uint8)
    enc[(stack >= a.min) & (enc == 0)] = 1

    os.makedirs(a.out, exist_ok=True)
    for f in os.listdir(a.out):
        if f.startswith('strip-') and f.endswith('.png'):
            os.remove(os.path.join(a.out, f))
    per = 8
    files = []
    for s in range(0, len(enc), per):
        part = enc[s:s + per]
        img = np.zeros((180 * per, 360), np.uint8)
        img[:180 * len(part)] = part.reshape(-1, 360)
        name = f'strip-{s // per:02d}.png'
        Image.fromarray(img, 'L').save(os.path.join(a.out, name), optimize=True)
        files.append(name)
    meta = {
        'source': 'Timmermann & Friedrich 2016, Nature, doi:10.1038/nature19365',
        'scenario': a.scenario,
        'file': os.path.basename(a.nc),
        'variable': a.var,
        'units': a.units,
        'frames': [float(t) for t in targets],
        'perStrip': per,
        'files': files,
        'grid': {'w': 360, 'h': 180, 'lon0': -180, 'lat0': 90, 'step': 1},
        'encode': {'scale': a.scale, 'vmax': round(vmax, 4), 'min': a.min},
    }
    with open(os.path.join(a.out, 'index.json'), 'w') as fh:
        json.dump(meta, fh, indent=1)
    size = sum(os.path.getsize(os.path.join(a.out, f)) for f in files)
    print(f'wrote {len(targets)} frames in {len(files)} strips, {size / 1024:.0f} KB, vmax {vmax:g} {a.units}')


if __name__ == '__main__':
    main()
