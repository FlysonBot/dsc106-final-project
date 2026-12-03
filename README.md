# Are the hottest and coldest months getting closer together?

DSC 106 final project (Fall 2026) by Flyson Lin, Krishang Khandelwal and Sungsan Rhie.

Live page: https://flysonbot.github.io/dsc106-final-project/

An interactive D3 article about the gap between each U.S. state's hottest and
coldest month from 1850 to 2014, using the CMIP6 CanESM5 historical simulation.

## Files

- `index.html`, `style.css`, `main.js`: the page and its D3 code
- `data/state_monthly_tas.csv`: monthly mean temperature per state
- `data/prepare_data.py`: script that built the CSV from the CMIP6 source
- `states-10m.json`: U.S. Atlas map geometry
- `vendor/`: local copies of D3 and topojson-client

## Run locally

Serve the folder with any static server, for example `python -m http.server`,
then open http://localhost:8000.
