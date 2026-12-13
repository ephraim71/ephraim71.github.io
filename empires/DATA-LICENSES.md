# Data and licences

| What | Where it is used | Source | Licence |
|---|---|---|---|
| States, empires, borders, years, areas, groupings | `data/era-*.json`, `data/meta.json`, `data/bbox.json` | [Cliopatria](https://github.com/Seshat-Global-History-Databank/cliopatria), Seshat Global History Databank ([Zenodo](https://zenodo.org/records/13363121)) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| Coastlines | `data/land.json` | [Natural Earth](https://www.naturalearthdata.com/) 1:50m land, through [world-atlas](https://github.com/topojson/world-atlas) 2.0.2 | Public domain (Natural Earth); world-atlas ISC |
| d3 7.9.0 | `d3.min.js` | https://d3js.org | ISC |

## Changes made to Cliopatria

The files in `data/` are a derived version of Cliopatria, shared under the same CC BY 4.0 licence. Compared with the original:

- Borders are simplified with mapshaper (interval about 5 km) and coordinates are rounded to a grid of about 1 km.
- Rows are split into time chunks; a row that spans two chunks appears in both.
- Each row gets a label point (the point inside its biggest piece that is farthest from its edge) and a bounding box.
- Each name gets a colour. Rows that Cliopatria lists as members of a larger state (for example "British Africa" in "(British Empire)") are drawn in that larger state's colour and labelled with its name.
- Rows of type RELATION (alliances, personal unions, nominal overlordship) are kept in `meta.json` but not drawn.

Names, years, areas, Wikipedia titles and memberships are copied unchanged. Areas shown in the app are Cliopatria's own `Area` field.

Please credit: "Cliopatria, Seshat Global History Databank, CC BY 4.0".
