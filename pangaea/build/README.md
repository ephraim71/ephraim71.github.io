# Rebuilding pangaea.json

You only need this if you change the plate model, the country outlines, or `features.json`
(mountain belts, fossil sites and their descriptions). The site itself is plain static files.

## 1. Install

```sh
python3 -m venv .venv && . .venv/bin/activate
pip install -r build/requirements.txt
```

## 2. Download the inputs

```sh
mkdir -p inputs && cd inputs
# Plate model (Zahirovic et al. 2022), bundled inside the pyBacktrack wheel
pip download --no-deps pybacktrack==1.5.0 -d .
python3 -c "import zipfile,glob; zipfile.ZipFile(glob.glob('pybacktrack-*.whl')[0]).extractall('pbt')"
# Country outlines (Natural Earth via world-atlas) and country regions (world-countries)
curl -sSL https://registry.npmjs.org/world-atlas/-/world-atlas-2.0.2.tgz | tar xz -C . && mv package world-atlas
curl -sSL https://registry.npmjs.org/world-countries/-/world-countries-5.1.0.tgz | tar xz -C . && mv package world-countries
cd ..
```

## 3. Build

```sh
python3 build/build.py \
  --model inputs/pbt/pybacktrack/bundle_data/reconstruction/Z22 \
  --atlas inputs/world-atlas/countries-50m.json \
  --countries inputs/world-countries/countries.json
```

This writes `pangaea.json` in the repository root. It takes a few seconds.

To change only the time range (`TMAX` in `build.py`) without rebuilding the shapes, run

```sh
python3 build/build.py --model inputs/pbt/pybacktrack/bundle_data/reconstruction/Z22 --rotations-only
```

The Zahirovic et al. (2022) model runs from 410 million years ago to today, so 410 is as far back as this data goes.

With pygplates 1.1.0 the result matches the published `pangaea.json` except for how Antarctica is cut into plate pieces
(pygplates 1.1 changed how polygons are split across plates).

## 4. Add the future projection

```sh
curl -sSL -o inputs/PB2002_plates.json https://raw.githubusercontent.com/fraxen/tectonicplates/master/GeoJSON/PB2002_plates.json
python3 build/future.py --plates inputs/PB2002_plates.json --json pangaea.json
```

This cuts every piece again along today's plate boundaries (PB2002, Bird 2003), tags each piece and point with the plate it sits on today,
and stores each plate's present-day rotation pole and rate from NNR-MORVEL56 (Argus et al. 2011, Table 1).
Bird's small plates are carried on the large plate around them (`FOLD` in `future.py`), because their fast spin cannot be projected far ahead.
It also stores the hand-set Somalaya illustration used beyond +50 (`ILLUS_*` in `future.py`).
Run it after every full build or `--rotations-only` run. On a file that already has `future`, it only refreshes the plate rates and the illustration, because cutting the pieces twice would split them again.

After rebuilding, bump `VERSION` in `sw.js` so people who installed the app get the new data.

## What the file holds

- `times`: the time steps in millions of years (0 to 410, every 5)
- `rot`: for each plate id, one rotation (a unit quaternion `[w, x, y, z]`) per time step
- `countries`: today's countries, each cut into pieces by plate (`p` plate id, `a` age of the plate polygon, `r` outline as `[lon, lat]`)
- `crust`: continental crust outlines from the static plate polygons
- `mountains`, `mgroups`, `fossils`: from `features.json`, with a plate id added to every point
- `f` on every piece, and a last element on every mountain and fossil point: the code of the plate it sits on today (`future.py`)
- `future`: `max` (how many million years ahead the app goes) and `plates`, each `[pole latitude, pole longitude, degrees per million years]`, and `illus`: `to` (how far the illustration goes), `plate` (the one plate that moves) and `q` (its rotation from its `max` position to its `to` position; the app eases into it, and holds every other plate at `max`)
