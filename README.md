# ephraim71.github.io

Interactive visualizations, all in this one repository: **https://ephraim71.github.io/**

Each visualization is a static site in its own folder, served by GitHub Pages at `https://ephraim71.github.io/<folder>/`.

| Visualization | Live | Code |
|---|---|---|
| Pangaea explorer | https://ephraim71.github.io/pangaea/ | [`pangaea/`](pangaea/) |
| Rise and fall of empires | https://ephraim71.github.io/empires/ | [`empires/`](empires/) |
| The first voyage around the world | https://ephraim71.github.io/voyages/ | [`voyages/`](voyages/) |

## Contributing

Issues and pull requests are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md), and the guide inside each folder.

## Adding a visualization

1. Make a folder with the site in it, starting from an `index.html`. Use relative paths only, so it works from its folder.
2. Add a `README.md` with credits, and a `LICENSE` if it differs from the one at the root.
3. Add an entry to [`projects.json`](projects.json) with its name, path, code link, an image and a one-line description.
4. Add a row to the table above.

## Licence

Code is [MIT](LICENSE) unless a folder says otherwise. Data and third-party files keep their own licences, listed in each folder.
