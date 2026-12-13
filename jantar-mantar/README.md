# Jantar Mantar in 3D

Interactive 3D models of the stone instruments at Jantar Mantar, Jaipur, the observatory Sawai Jai Singh II completed in 1734.
Move the time and date and watch the shadows give the time, the sun's position and its zodiac sign, the way the real instruments do.

**Open it: https://ephraim71.github.io/jantar-mantar/**

- **Samrat Yantra:** the giant sundial. Pick any date and time and read the local solar time off the shadow, then see how it differs from Indian Standard Time.
- **Rashivalaya Yantra:** twelve sundials, one for each zodiac sign. Each is tilted so it lines up with the sky at the moment its sign crosses the meridian. Jump to that moment and read the sun's longitude on its scale.
- **Jai Prakash Yantra:** two hollow hemispheres that map the sky. The shadow of a small ring gives the sun's altitude, direction and sign.
- Works on phones and desktops, offline after the first visit, and can be installed to your home screen.

## How it works

The sun's position is computed in the browser with the equations from Jean Meeus, *Astronomical Algorithms* (ch. 25), as used by NOAA's solar calculator.
The shadow on each instrument is found by casting a ray from the sun past the gnomon edge or ring onto the instrument's surface.

The models are checked against independent sources:

- Sun altitude, direction and ecliptic longitude agree with [Astropy](https://www.astropy.org/) to within 0.01° for dates from 1734 to 2026.
- Solar noon in Jaipur agrees with published sunrise and sunset tables to within about a minute.
- For every moment in 2026 when a Rashivalaya instrument lines up with the sky in daylight, the shadow on its scale reads the sun's ecliptic longitude exactly.

Dimensions come from the UNESCO World Heritage nomination and ICOMOS evaluation, and from published descriptions of the site.
The shapes are simplified: the models are built from these measurements, not from survey scans, and small details differ from the stones.
The [About page](https://ephraim71.github.io/jantar-mantar/about.html) lists every source and the numbers used.

## Run it locally

```sh
python3 -m http.server 8000
```

Then open http://localhost:8000.

## Contributing

Issues and pull requests are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md).

## Credits and licences

- Code: [MIT](LICENSE), © 2026 Ephraim Raj
- [three.js](https://threejs.org) r170, MIT, included in `vendor/` with its licence
- Measurements: UNESCO World Heritage Centre, [nomination 1338](https://whc.unesco.org/en/list/1338/) and its ICOMOS evaluation; [jantarmantar.org](https://www.jantarmantar.org/)
- Sun equations: J. Meeus, *Astronomical Algorithms*, 2nd ed. (1998); NOAA Global Monitoring Laboratory solar calculator

All models and images in this repository were made for it. No third-party 3D models or photos are used.

Part of a collection of interactive visualizations: https://ephraim71.github.io/
