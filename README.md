# StrataFlow — ai-strataflow.com

Company website for **StrataFlow**: AI surrogate wildfire models, starting with Forest Park in Portland, Oregon.

Plain static site, with no build step and no framework.

```
index.html          page content
styles.css          design + animations
main.js             hero fire simulation, hazard-map slider, scroll effects, contact form
assets/
  terrain(-light).webp  shaded-relief + land-cover basemap (dark / light theme)
  hazard(-light).webp   relative burn-probability map (dark / light theme)
  fp-data.js        simulation grid: elevation, fuel class, park mask, labels
tools/              Python pipeline that builds the files in assets/
```

## Preview locally

Open `index.html` in a browser, or serve the folder:

```sh
python3 -m http.server 8000   # then visit http://localhost:8000
```

## Deploy

Any static host works (GitHub Pages, Netlify, Cloudflare Pages). Point the
`ai-strataflow.com` DNS records at the host and add the custom domain in its settings.

## Rebuilding the map assets

```sh
cd tools
python3 fetch_dem.py                       # terrain tiles -> tools/data/tiles
curl --data-urlencode "data@osm_landcover.overpassql"  https://overpass-api.de/api/interpreter -o data/osm.json
curl --data-urlencode "data@osm_park_rivers.overpassql" https://overpass-api.de/api/interpreter -o data/osm2.json
python3 build_forest_park_assets.py ../assets 2400   # needs numpy + Pillow
# SKIP_SIM=1 re-renders the maps from the saved simulation (data/bp.npy)
```

The hero animation and the strata "fire behavior" layer use a **simplified minimum-travel-time
spread model** (Dijkstra on a 16-neighbour stencil, with fuel, slope, wind and smooth spatial
noise, on a ~49 m grid). The hazard preview was built with a simplified stochastic model.
Both illustrate the approach and are not StrataFlow's production surrogate model.

## Data attribution

- Land cover, roads, park boundary: © OpenStreetMap contributors, ODbL
- Elevation: AWS Terrain Tiles (Mapzen / USGS-derived)

## Before launch

- [ ] Replace the placeholder email `hello@ai-strataflow.com` if needed (in `index.html` and `main.js`)
- [ ] Optionally swap the mailto contact form for a form service (Formspree, Netlify Forms)
