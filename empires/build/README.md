# Building the data

`build.mjs` reads Cliopatria's `cliopatria.geojson` and writes the files in `../data/`:

- `era-N.json`: borders for one time chunk, as shared arcs (TopoJSON style, with arc references delta-encoded).
- `meta.json`: names (`P`), rows (`R`: name, from, to, area km², larger state it belongs to, label point) and group rows (`G`).
- `bbox.json`: a lon/lat box for each row, used to find who ruled a tapped place.
- `land.json`: coastlines.

```sh
npm install
node --max-old-space-size=8000 build.mjs path/to/cliopatria.geojson ../data
```

Built from Cliopatria commit 04b4e06 (24 November 2026), downloaded 13 December 2026.
