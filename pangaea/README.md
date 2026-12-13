# Pangaea explorer

An interactive map of the supercontinent Pangaea, with today's countries placed where they sat about 250 million years ago.

**Open it: https://ephraim71.github.io/pangaea/**

- Pan and zoom like a web map, or switch to a globe
- Drag the time slider from today back to 410 million years ago, before Pangaea formed, and watch the continents come together and drift apart
- Search any country, major city, fossil or mountain belt
- See the evidence for continental drift: mountain belts and fossils (Mesosaurus, Glossopteris, Lystrosaurus, Cynognathus) that line up across oceans once the continents are put back together
- Works offline and can be installed to your phone's home screen

## How it works

Every country outline is cut into pieces along the plates of a published plate tectonic model (Zahirovic et al. 2022).
For each plate the model gives a rotation at every time step, and the map rotates each piece by its plate's rotation.
The data is prepared once by [`build/build.py`](build/README.md) into `pangaea.json`, and the page does the rest in the browser with d3.

Positions are model estimates. Cities, fossil sites and mountain belts are placed approximately.

## Run it locally

```sh
python3 -m http.server 8000
```

Then open http://localhost:8000.

## Contributing

Issues and pull requests are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md).

## Credits and licences

- Code: [MIT](LICENSE), © 2026 Ephraim Raj
- Plate model: Zahirovic et al. (2022), [doi:10.5281/zenodo.13899315](https://doi.org/10.5281/zenodo.13899315), CC BY 4.0
- Country outlines: [Natural Earth](https://www.naturalearthdata.com/) (public domain) via [world-atlas](https://github.com/topojson/world-atlas)
- Country regions: [world-countries](https://github.com/mledoze/countries), ODbL 1.0
- [d3.js](https://d3js.org), ISC
- `pangaea.json` is shared under the ODbL 1.0

Full details are in [DATA-LICENSES.md](DATA-LICENSES.md).

Part of a collection of interactive visualizations: https://ephraim71.github.io/
