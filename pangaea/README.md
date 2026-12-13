# Pangaea explorer

An interactive map of the supercontinent Pangaea, with today's countries placed where they sat about 250 million years ago.

**Open it: https://ephraim71.github.io/pangaea/**

- Pan and zoom like a web map, or switch to a globe
- Drag the time slider from today back to 410 million years ago, before Pangaea formed, and watch the continents come together and drift apart
- Carry on 50 million years into the future: a projection that keeps each plate moving at the speed and direction measured today, so you can watch East Africa pull away along the rift and Australia head for Southeast Asia, then an illustration out to 200 million years of Somalia crossing the Indian Ocean and hitting India
- Search any country, major city, fossil or mountain belt
- See the evidence for continental drift: mountain belts and fossils (Mesosaurus, Glossopteris, Lystrosaurus, Cynognathus) that line up across oceans once the continents are put back together
- Works offline and can be installed to your phone's home screen

## How it works

Every country outline is cut into pieces along the plates of a published plate tectonic model (Zahirovic et al. 2022).
For each plate the model gives a rotation at every time step, and the map rotates each piece by its plate's rotation.
The data is prepared once by [`build/build.py`](build/README.md) into `pangaea.json`, and the page does the rest in the browser with d3.

For the future, each piece is also tagged with the plate it sits on today (PB2002, Bird 2003), and each plate keeps turning about its present-day pole at its present-day rate (NNR-MORVEL56, Argus et al. 2011).
That is a straight-line projection, not a prediction: real plates change course over tens of millions of years, and new boundaries such as a full split of the Somali plate from Nubia are not modelled. The projection stops at 50 million years for that reason.
Further out, the app mentions one published thought experiment: Somalia and Madagascar break off along the East African Rift, cross the Indian Ocean and collide with India's west coast about 200 million years from now, building the "Somalaya" mountains (van Hinsbergen & Schouten 2021, *American Journal of Science* 321(6), 955–1031, [doi:10.2475/06.2021.09](https://doi.org/10.2475/06.2021.09)). The app draws it from +50 to +200 as an illustration, not data. The paper has no data files, so the path is set by hand: the Somali plate is carried along the great circle that takes Mogadishu toward Kochi until Somalia's coast is against India's, and every other plate is held at its +50 position.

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
- Present-day plate motions for the future projection: NNR-MORVEL56, Argus, Gordon & DeMets (2011), [doi:10.1029/2011GC003751](https://doi.org/10.1029/2011GC003751)
- Present-day plate outlines: PB2002, Bird (2003), [doi:10.1029/2001GC000252](https://doi.org/10.1029/2001GC000252), via [tectonicplates](https://github.com/fraxen/tectonicplates) by Hugo Ahlenius, Nordpil, ODC-By 1.0
- Country outlines: [Natural Earth](https://www.naturalearthdata.com/) (public domain) via [world-atlas](https://github.com/topojson/world-atlas)
- Country regions: [world-countries](https://github.com/mledoze/countries), ODbL 1.0
- [d3.js](https://d3js.org), ISC
- `pangaea.json` is shared under the ODbL 1.0

Full details are in [DATA-LICENSES.md](DATA-LICENSES.md).

Part of a collection of interactive visualizations: https://ephraim71.github.io/
