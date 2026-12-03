# The U.S. warmed. So why did summer and winter drift further apart?

DSC 106 final project (Fall 2026) by Flyson Lin, Krishang Khandelwal and Sungsan Rhie.

Live page: https://flysonbot.github.io/dsc106-final-project/

An interactive D3 article about the gap between each U.S. state's hottest and
coldest month from 1850 to 2014, using the CMIP6 CanESM5 historical simulation.

## Files

- `index.html`, `style.css`: the page and its styles
- `data.js`: loads the CSV and map shapes once for both scripts
- `story.js`: the scroll-driven story map at the top of the page
- `main.js`: the explore map and the single-state chart
- `data/state_monthly_tas.csv`: monthly mean temperature per state
- `data/prepare_data.py`: script that built the CSV from the CMIP6 source
- `states-10m.json`: U.S. Atlas map geometry
- `vendor/`: local copies of D3 and topojson-client

## Run locally

Serve the folder with any static server, for example `python -m http.server`,
then open http://localhost:8000.
