# Out of Africa: how modern humans spread

A phone-friendly map with a time slider from 320,000 years ago to today. Dated evidence for modern humans
(fossils, stone tools, footprints, camps, ancient DNA) appears at the age its researchers published,
beside Neanderthal and Denisovan sites and the times these groups had children together.

Live: https://ephraim71.github.io/migration/

## What is on the map

- **Orange points**: modern humans. Solid = broadly accepted. Hollow ring = the date or finding is disputed;
  the card cites both sides.
- **Blue / purple points**: Neanderthal / Denisovan remains. Bright while the slider is inside their dated range.
- **Pink**: mixing between groups. Bands under the slider show when; chips above the time show what is going on.
  Most mixing events have no known place, so they get no point. Where the evidence is one person's bones
  (Oase 1, Bacho Kiro, Denny), a diamond marks where the bones were found.
- **Paler sea**: sea floor less than 200 m deep today, a rough stand-in for land exposed when the sea was
  about 120 m lower in the last ice age.

No routes or arrows are drawn: the paths people took are mostly unknown.

## No new research

Every site, date, range, percentage and note restates what a published paper says, and each entry lists
its sources with DOIs. Where researchers disagree, the entry is marked disputed and cites both sides.
The tables are plain JSON so anyone can check or correct them:

- `data/modern.json`: modern human sites and a few milestones (out of Africa, last ice age, the Americas, Polynesia)
- `data/archaic.json`: Neanderthal and Denisovan sites, mixing events, and how much archaic DNA people carry today
- `data/land.json`, `data/shelf.json`: base map from Natural Earth, built by `build/build-base.mjs`

Fields in the site tables: `kya` (thousands of years ago, with 2000 CE as "present"), `kyaMin`/`kyaMax`
(the range the source gives), `status` (`accepted` or `debated`), `coordPrecision` (`approximate` where the
exact site is not published), `sources` (citation, DOI, and the page that was read).

## Contributing

A new paper that changes a date, or a site that should be here? Open an issue or a pull request that edits
the JSON and links the paper. Please keep notes short, plain and faithful to the source.

## Files

- `index.html`, `style.css`, `app.js`: the app (d3 on a canvas, no build step)
- `d3.min.js` (ISC), `topojson-client.min.js` (ISC): vendored libraries
- `build/`: rebuilds the base map (`npm ci && node build-base.mjs`, then `node check.mjs`)
- `sw.js`, `manifest.webmanifest`, `icons/`: offline use and Add to Home Screen

Code: MIT (see the repository licence). Data credits: see `DATA-LICENSES.md`.

## Model density layer (optional)

The shaded layer is the human dispersal model of Timmermann & Friedrich (2016, Nature, doi:10.1038/nature19365), scenario A unless noted in `data/density/index.json`. It is a simulation, not evidence, and the map's card for it lists where it differs from the dated finds. The page shows the layer only when `data/density/` exists. To build it from the model's netCDF file:

    python3 -m pip install numpy netCDF4 Pillow
    python3 build/build-density.py MODEL.nc --inspect
    python3 build/build-density.py human_density.nc --var human_density_a --time-unit kyr --time-origin bp --scenario "A (early exit)"

`human_density.nc` (about 130 MB) is the model's "human density" file from the ICCP Climate Data server; `human_density_a` is scenario A (early exit) and `human_density_b` scenario B (late exit), in individuals per 100 km², one snapshot per 1,000 years.

The model data's licence is set by its authors' data server and must be checked before the frames are published.
