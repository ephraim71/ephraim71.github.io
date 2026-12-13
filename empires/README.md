# Rise and fall of empires

One world map with a time slider from 3400 BCE to 2024. Drag it and watch states and empires grow, split and disappear.

Live: https://ephraim71.github.io/empires/

- **Slider:** drag through 5,400 years, step a year at a time, or press play.
- **Follow an empire:** search for one, or tap it on the map. It is highlighted and a chart shows its area through time. Drag along the chart to move through its history.
- **Who ruled here:** tap any place to list every state that held it, in order.
- Works offline once loaded and can be added to a phone's home screen.

## Data

Everything on the map comes from [Cliopatria](https://github.com/Seshat-Global-History-Databank/cliopatria), an open dataset of more than 1,600 political entities from 3400 BCE to 2024 made by the [Seshat Global History Databank](https://seshatdatabank.info/), licensed [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). It is described in Bennett et al., "Cliopatria – A geospatial database of world-wide political entities from 3400BCE to 2024CE", *Scientific Data* 12 (2025), https://doi.org/10.1038/s41597-025-04516-9.

This map draws what the dataset says. No borders, names or dates are added or edited by hand. The changes are listed in [DATA-LICENSES.md](DATA-LICENSES.md).

Limits of the data, also shown in the app's About panel:

- Borders are approximate and are one reading of where control lay.
- Early periods have few snapshots, so borders change in big steps.
- States under about 5,000 km² or that lasted under about 50 years are left out.
- Steppe and nomadic empires are among the most disputed.

Wrong border or date? Cliopatria takes corrections through its own repository, and they reach this map when it is rebuilt.

## How it is built

`build/build.mjs` turns `cliopatria.geojson` into the files in `data/`: borders simplified to about 5 km, rounded, and split into eleven time chunks so the app only downloads the era on screen (15 to 210 KB each, compressed). See [CONTRIBUTING.md](CONTRIBUTING.md).

The app is plain HTML, CSS and JavaScript with [d3](https://d3js.org/) drawing to a canvas.

## Licence

Code: MIT, see [LICENSE](LICENSE). Data: see [DATA-LICENSES.md](DATA-LICENSES.md).
