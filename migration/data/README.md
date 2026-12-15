# Human density data

`human_density_a.json.gz` holds scenario A (early exit) of the human dispersal simulation by Timmermann and Friedrich (2016). It has every time step at the full 1° grid resolution. Scenario B (late exit) is not included.

## Source

- File: `human_density.nc`, from the IBS Center for Climate Physics THREDDS server:
  https://climatedata.ibs.re.kr:8443/thredds/fileServer/human-dispersal-simulation/human_density.nc
  (129.6 MB, SHA-256 `1986a90332320f9a555a1e12e6a78fa09c03beb051e4d3b8e9eacd010b071462`)
- Dataset page: https://climatedata.ibs.re.kr/data/human-dispersal-simulation
- Paper: A. Timmermann and T. Friedrich, "Late Pleistocene climate drivers of early human migration", *Nature* 538, 92–95 (2016), doi:10.1038/nature19365
- Licence: the source page gives no licence. Cite the paper above when you use the data.

## Variables and units

| Field | Meaning | Units |
|---|---|---|
| `val` | Human density (`human_density_a`, "human density - early exit scenario") | individuals per 100 km² |
| `mtime` | Model time, 1 to 125 in steps of 1 | kyr B.P. (thousands of years before present) |
| `lon` | Cell centres, −19.5 to 339.5, 360 cells | degrees east |
| `lat` | Cell centres, −89.5 to 89.5, 180 cells | degrees north |

In the source, densities run from about 1e-12 to 28.74. Cells with no value (ocean or not yet reached) are missing there, not zero.

## Layout

The file is gzip-compressed JSON (4.1 MB compressed, 11 MB uncompressed). It is sparse, so only occupied cells are listed:

```
{ "units", "time_units", "nlat": 180, "nlon": 360, "lon": [...], "lat": [...], "mtime": [...],
  "frames": [ { "mtime": 1.0, "idx": [...], "val": [...] }, ... ] }
```

- There is one frame per time step, ordered as in the source: 1 kyr B.P. first and 125 kyr B.P. last.
- `idx[k] = lat_index * 360 + lon_index` gives the cell, and `val[k]` is the density in it. Any cell that isn't listed is missing.
- Values are rounded to 4 significant figures, so the largest relative error is 0.05%. Otherwise the data is unchanged: the missing cells match the source exactly.
