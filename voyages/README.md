# The first voyage around the world

Magellan and Elcano's voyage of 1519 to 1522 on a globe you step through stop by stop: from Seville through the strait, across the Pacific, to Mactan and the Spice Islands, and the Victoria's return.

Live: https://ephraim71.github.io/voyages/

- **Step through:** Back and Next move between 24 stops, each with its date and a short note. Tap a stop on the map to jump to it.
- **Ships:** the bar at the top shows which of the five ships are still sailing.
- **Globe or flat map:** drag to turn, pinch or scroll to zoom.
- Works offline once loaded and can be added to a phone's home screen. Link to a stop with `#n`, for example `#16` for Mactan.

## What is exact and what is not

- Stops and dates follow the published accounts, mainly Antonio Pigafetta's journal and Francisco Albo's logbook, as summarised in Wikipedia's [Magellan expedition](https://en.wikipedia.org/wiki/Magellan_expedition) and [Timeline of the Magellan expedition](https://en.wikipedia.org/wiki/Timeline_of_the_Magellan_expedition) articles and the works they cite.
- Stop positions are modern places, close to but not the exact anchorages.
- The lines between stops are a reconstruction. Solid lines follow coasts and channels where the route is clear. Dashed lines cross open sea where the exact track is not known.
- San Pablo island is a probable identification (Puka-Puka). Where sources disagree on a date, the note says so.

All stops, dates, notes and route points are in [`data/stops.json`](data/stops.json). Corrections with a source are welcome.

## Files

| What | File | Source | Licence |
|---|---|---|---|
| Stops, dates, notes, route | `data/stops.json` | Written for this map from the sources above | MIT |
| Coastlines | `data/land.json`, `data/land-110m.json` | [Natural Earth](https://www.naturalearthdata.com/) 1:50m and 1:110m land, through [world-atlas](https://github.com/topojson/world-atlas) 2.0.2 | Public domain; world-atlas ISC |
| d3 7.9.0 | `d3.min.js` | https://d3js.org | ISC |
| topojson-client 3.1.0 | `topojson-client.min.js` | https://github.com/topojson/topojson-client | ISC |
