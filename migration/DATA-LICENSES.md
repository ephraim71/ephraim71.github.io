# Data and licences

| What | Source | Licence |
|---|---|---|
| Land (`data/land.json`) | Natural Earth 1:50m land v4.1.0, via the npm package world-atlas 2.0.2 | Public domain (world-atlas packaging: ISC) |
| Shelf (`data/shelf.json`) | Complement of Natural Earth 1:10m bathymetry, 200 m layer (`ne_10m_bathymetry_K_200`, v4.1.0) | Public domain |
| Site and event tables (`data/modern.json`, `data/archaic.json`) | Compiled from the peer-reviewed papers cited in each entry | Facts from the cited papers; the table and its wording are released under CC BY 4.0. Please cite the original papers. |
| Model density (`data/human_density_b.json.gz` and `data/human_density_a.json.gz`, frames in `data/density/` from B) | `human_density_b` (scenario B, late exit) and `human_density_a` (scenario A, early exit) from `human_density.nc`, Timmermann & Friedrich 2016, Nature, https://doi.org/10.1038/nature19365, via the ICCP Climate Data server, https://climatedata.ibs.re.kr/data/human-dispersal-simulation/human-density | The source page gives no licence. Please cite the paper. |
| d3 7.9.0 | https://d3js.org | ISC |
| topojson-client 3.1.0 | https://github.com/topojson/topojson-client | ISC |

Sea level at the Last Glacial Maximum ("roughly 120 m lower; estimates about 105 to 163 m") is as
summarised in Lambeck et al. 2014, PNAS, https://doi.org/10.1073/pnas.1411762111.
Coordinates come from each site's paper or Wikipedia article, as noted in `coordSource`.
