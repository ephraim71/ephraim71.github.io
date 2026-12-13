# Data and third-party licences

The code in this repository (`index.html`, `sw.js`, `build/build.py`) is under the MIT licence in [LICENSE](LICENSE).
The data and bundled library come from the sources below, each under its own licence.

| What | Source | Licence | Used for |
|---|---|---|---|
| Plate rotations and static plate polygons | Zahirovic, S. et al. (2022), *Subduction kinematics and carbonate platform interactions*, Geoscience Data Journal. Model files: [doi:10.5281/zenodo.13899315](https://doi.org/10.5281/zenodo.13899315), as bundled in [pyBacktrack](https://github.com/EarthByte/pyBacktrack) 1.5.0 | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | Moving every piece of land back in time; continental crust outlines |
| Country outlines | [Natural Earth](https://www.naturalearthdata.com/) Admin 0 countries 1:50m, via the [world-atlas](https://github.com/topojson/world-atlas) 2.0.2 TopoJSON | Natural Earth: public domain. world-atlas: ISC | Today's countries on the map |
| Country regions | [world-countries](https://github.com/mledoze/countries) 5.1.0 by Mohammed Le Doze | [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/) | Grouping countries by continent |
| Cities, mountain belts, fossil sites | Hand-entered approximate coordinates (`index.html`, `build/features.json`) | MIT, with the code | Map markers |
| d3.js 7.9.0 (`d3.min.js`) | [d3js.org](https://d3js.org), Copyright 2010-2023 Mike Bostock | [ISC](https://github.com/d3/d3/blob/main/LICENSE) | Map projection and drawing |

## pangaea.json

`pangaea.json` is a database derived from the sources above by `build/build.py`.
It is made available under the [Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/),
with attribution to Zahirovic et al. (2022), Natural Earth and world-countries as listed above.
If you publish something made from it, credit those sources and share your adapted database under the ODbL.

Plate reconstructions are models, not exact history. Positions of cities, mountain belts and fossil sites are approximate.
