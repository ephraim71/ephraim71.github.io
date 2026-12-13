# Contributing to Jantar Mantar in 3D

Thanks for helping. Fixes, more instruments, better measurements and clearer explanations are all welcome.

## Run it locally

The site is static files with no build step. Serve the folder and open it:

```sh
python3 -m http.server 8000
# then open http://localhost:8000
```

Opening the pages straight from disk won't work, because browsers block JavaScript modules on `file://` pages.

## Where things live

| File | What it is |
|---|---|
| `index.html` | Landing page with a card for each instrument. |
| `samrat.html`, `js/samrat.js`, `js/samrat-geom.js` | The Samrat Yantra page, its scene and its geometry. |
| `rashivalaya.html`, `js/rashivalaya.js`, `js/rashi-geom.js` | The twelve Rashivalaya instruments. |
| `jai-prakash.html`, `js/jai-prakash.js` | The Jai Prakash Yantra. |
| `js/astro.js` | Sun position, sidereal time, IST conversions and the zodiac signs. Shared by every page. |
| `js/common.js` | Shared three.js stage, labels and the date and time control. |
| `css/site.css` | Styles for all pages. |
| `about.html` | Method, checks and sources. Update it when you change a number. |
| `vendor/` | three.js and OrbitControls, unmodified. |
| `sw.js` | Offline cache. Bump `VERSION` whenever you change any file. |
| `manifest.webmanifest`, `icons/` | Install-to-home-screen support. |

## Making a change

1. Open an issue first for anything bigger than a small fix, so we can agree on the approach.
2. Fork the repo (ephraim71/ephraim71.github.io) and make a branch. This app lives in the `jantar-mantar/` folder.
3. Keep pull requests focused on one thing, and describe what a user will see differently.
4. Check it in a desktop browser and a phone-sized window.
5. If you change a measurement or the sun model, say where the new value comes from, and check the result against an independent source such as Astropy or a published solar table.
6. Only add images, models or data that you made yourself or that can be shared publicly, and credit them in the README.

## Ideas that would help

- More instruments: Laghu Samrat, Ram Yantra, Chakra Yantra, Dakshinottara Bhitti, Kapala
- Survey-accurate dimensions for any instrument
- Translations, especially Hindi
- Accessibility: keyboard navigation and screen-reader labels

By contributing you agree that your code is released under the MIT licence.
