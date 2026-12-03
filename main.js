const months = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

const slider = document.querySelector("#year");
const menu = document.querySelector("#state");
const playButton = document.querySelector("#play");
const tooltip = document.querySelector("#tooltip");
const mapNote = document.querySelector("#map-note");
const viewButtons = document.querySelectorAll('input[name="view"]');

let year = 2014;
let selectedState = "CA";
let timer;
let view = "gap";
let measure = "gap";
const measureMenu = document.querySelector("#measure");
const labels = {
  gap: "Annual gap",
  hot: "Hottest month",
  cold: "Coldest month",
};

// The map and line chart show 30-year averages. "year" is the last year of that period.
const WINDOW = 30;
const FIRST_END = 1850 + WINDOW - 1; // 1879, the first full 30-year period

function period(end) {
  return `${end - WINDOW + 1}–${end}`;
}

// One sentence under the map controls saying exactly what the map shows
function mapCaption(year) {
  if (view === "gap") {
    if (measure === "gap") {
      return `Each state's average annual gap over ${period(year)}, calculated as the mean temperature of its hottest month minus the mean temperature of its coldest month.`;
    }
    return `The average temperature of each state's ${measure === "hot" ? "hottest" : "coldest"} month over ${period(year)}.`;
  }
  if (measure === "gap") {
    return `How much each state's average gap over ${period(year)} differs from its average gap over 1850–1879. Green means a wider gap than that average, purple a narrower one.`;
  }
  const which = measure === "hot" ? "hottest" : "coldest";
  return `How much warmer or cooler each state's ${which} month was over ${period(year)} than over 1850–1879.`;
}

function bothUnits(change) {
  const c = Math.abs(change);
  return `${c.toFixed(1)}°C (${(c * 1.8).toFixed(1)}°F)`;
}

function formatChange(change) {
  const rounded = Number(change.toFixed(1)) || 0;
  return (rounded > 0 ? "+" : "") + rounded.toFixed(1) + "°C";
}

async function start() {
  const [rows, geography] = await dataReady;
  const abbreviations = {};
  const annual = {};

  for (const row of rows) {
    abbreviations[row.name] = row.state;

    if (!annual[row.state]) {
      annual[row.state] = {};
    }

    if (!annual[row.state][row.year]) {
      annual[row.state][row.year] = {
        hot: row,
        cold: row,
        gap: 0,
      };
    }

    const summary = annual[row.state][row.year];

    if (row.temp > summary.hot.temp) {
      summary.hot = row;
    }

    if (row.temp < summary.cold.temp) {
      summary.cold = row;
    }

    summary.gap = summary.hot.temp - summary.cold.temp;
  }

  function average(state, key, start, end) {
    let total = 0;
    for (let currentYear = start; currentYear <= end; currentYear++) {
      const summary = annual[state][currentYear];
      total += key === "gap" ? summary.gap : summary[key].temp;
    }
    return total / (end - start + 1);
  }

  const baselines = {};
  for (const state in annual) {
    baselines[state] = {};
    for (const key of ["gap", "hot", "cold"]) {
      baselines[state][key] = average(state, key, 1850, 1879);
    }
  }

  // Long-term change for every state and measure:
  // 1985–2014 average minus 1850–1879 average
  const longTerm = {};
  for (const state in annual) {
    longTerm[state] = {};
    for (const key of ["gap", "hot", "cold"]) {
      longTerm[state][key] =
        average(state, key, 1985, 2014) - baselines[state][key];
    }
  }

  // Value shown on the map: the 30-year average ending in currentYear
  function displayedValue(state, currentYear) {
    const actual = average(state, measure, currentYear - WINDOW + 1, currentYear);
    return view === "change" ? actual - baselines[state][measure] : actual;
  }

  // One single year, used for the faint line in the state chart
  function singleYearValue(state, currentYear) {
    const summary = annual[state][currentYear];
    const actual = measure === "gap" ? summary.gap : summary[measure].temp;
    return view === "change" ? actual - baselines[state][measure] : actual;
  }

  // The month that was hottest (or coldest) most often during the period
  function usualMonth(state, key, end) {
    const counts = d3.rollup(
      d3.range(end - WINDOW + 1, end + 1),
      (v) => v.length,
      (y) => annual[state][y][key].month,
    );
    return months[d3.greatest(counts, (d) => d[1])[0] - 1];
  }

  let lower;
  let upper;
  // Color limits can be tighter than the chart's y-axis limits (see setView)
  let colorLower;
  let colorUpper;
  let currentColor;
  const stateFeatures = topojson.feature(
    geography,
    geography.objects.states,
  ).features;
  const states = stateFeatures.filter(function (state) {
    return abbreviations[state.properties.name];
  });

  function color() {
    return currentColor;
  }
  const map = d3.select("#map");
  const projection = d3.geoAlbersUsa().fitExtent(
    [
      [18, 18],
      [942, 582],
    ],
    { type: "FeatureCollection", features: states },
  );
  const path = d3.geoPath(projection);
  const shapes = map
    .selectAll("path")
    .data(states)
    .join("path")
    .attr("class", "state")
    .attr("d", path)
    .on("click", (event, d) => {
      selectedState = abbreviations[d.properties.name];

      menu.value = selectedState;
      update();
    })
    .on("mousemove", (event, d) => {
      tooltip.hidden = false;
      const state = abbreviations[d.properties.name];
      const start = year - WINDOW + 1;
      tooltip.innerHTML =
        `<strong>${d.properties.name} · ${period(year)} average</strong>` +
        `<br>Hottest month (usually ${usualMonth(state, "hot", year)}): ${average(state, "hot", start, year).toFixed(1)}°C` +
        `<br>Coldest month (usually ${usualMonth(state, "cold", year)}): ${average(state, "cold", start, year).toFixed(1)}°C` +
        `<br>Annual gap: ${average(state, "gap", start, year).toFixed(1)}°C` +
        `<br>${labels[measure]} · 1850–1879 average: ${baselines[state][measure].toFixed(1)}°C` +
        `<br>Shown on map: ${view === "change" ? formatChange(displayedValue(state, year)) + " relative to that average" : displayedValue(state, year).toFixed(1) + "°C"}`;
      let left = event.clientX + 14;
      let top = event.clientY + 14;

      if (left + tooltip.offsetWidth > window.innerWidth - 8) {
        left = window.innerWidth - tooltip.offsetWidth - 8;
      }

      if (top + tooltip.offsetHeight > window.innerHeight - 8) {
        top = window.innerHeight - tooltip.offsetHeight - 8;
      }

      tooltip.style.left = Math.max(8, left) + "px";
      tooltip.style.top = Math.max(8, top) + "px";
    })
    .on("mouseleave", () => {
      tooltip.hidden = true;
    });

  // Annotation layer: labels the two states whose 30-year averages moved the
  // most in each direction for the measure being shown
  const names = {};
  const centers = {};
  for (const feature of states) {
    const abbr = abbreviations[feature.properties.name];
    names[abbr] = feature.properties.name;
    centers[abbr] = path.centroid(feature);
  }
  const callouts = map.append("g").attr("class", "callouts");

  function extremes() {
    const ranked = Object.keys(longTerm).sort(
      (a, b) => longTerm[a][measure] - longTerm[b][measure],
    );
    return [ranked[0], ranked[ranked.length - 1]];
  }

  function drawFindings() {
    const [low, high] = extremes();
    const all = Object.keys(longTerm);
    const rose = all.filter((state) => longTerm[state][measure] > 0).length;
    const noun = {
      gap: "annual gap",
      hot: "hottest month",
      cold: "coldest month",
    }[measure];
    const up = measure === "gap" ? "widened" : "warmed";
    const down = measure === "gap" ? "narrowed" : "cooled";

    callouts
      .selectAll("g")
      .data([low, high])
      .join((enter) => {
        const group = enter.append("g");
        group.append("circle").attr("r", 4);
        group.append("rect");
        group.append("text").attr("class", "label");
        return group;
      })
      .attr("transform", (d) => `translate(${centers[d]})`)
      .each(function (d) {
        // Keep labels inside the 960-wide map
        const flip = centers[d][0] > 760;
        d3.select(this)
          .selectAll("text")
          .attr("x", flip ? -9 : 9)
          .attr("y", 4)
          .attr("text-anchor", flip ? "end" : "start")
          .text(`${names[d]} ${formatChange(longTerm[d][measure])} long-term`);
        // Same white tag as the story map labels (fitTag is in story.js)
        fitTag(d3.select(this));
      });

    const finding = document.querySelector("#finding");
    finding.replaceChildren();
    const lead = document.createElement("strong");
    lead.textContent = `Then vs. now: the ${noun} ${rose >= all.length / 2 ? up : down} in ${rose >= all.length / 2 ? rose : all.length - rose} of ${all.length} states.`;
    finding.append(
      lead,
      " Comparing each state's 1985–2014 average with its 1850–1879 average, the two extremes were ",
    );
    [high, low].forEach((state, i) => {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = `${names[state]} (${formatChange(longTerm[state][measure])})`;
      button.addEventListener("click", () => {
        selectedState = state;
        menu.value = state;
        update();
      });
      finding.append(button, i === 0 ? " and " : ".");
    });
    finding.append(
      " Both are labeled on the map; select one to follow it below.",
    );
  }

  const legend = d3
    .select("#legend")
    .append("svg")
    .attr("viewBox", "0 0 500 80")
    .style("max-width", "500px")
    .style("margin", "auto");

  const gradient = legend
    .append("defs")
    .append("linearGradient")
    .attr("id", "legend-colors");

  const ends = [
    { x: 25, anchor: "start", barHeight: 6 },
    { x: 475, anchor: "end", barHeight: 18 },
  ];

  const endLabels = legend
    .selectAll("g.end")
    .data(ends)
    .join("g")
    .attr("class", "end");

  endLabels
    .append("rect")
    .attr("x", (d) => (d.anchor === "start" ? d.x : d.x - 4))
    .attr("y", (d) => 24 - d.barHeight)
    .attr("width", 4)
    .attr("height", (d) => d.barHeight)
    .attr("fill", "#53666c");

  const endText = endLabels
    .append("text")
    .attr("x", (d) => (d.anchor === "start" ? d.x + 9 : d.x - 9))
    .attr("y", 22)
    .attr("text-anchor", (d) => d.anchor)
    .attr("font-size", 13)
    .attr("fill", "#1c343d");

  const middleText = legend
    .append("text")
    .attr("x", 250)
    .attr("y", 22)
    .attr("text-anchor", "middle")
    .attr("font-size", 12)
    .attr("fill", "#53666c");

  legend
    .append("rect")
    .attr("x", 25)
    .attr("y", 30)
    .attr("width", 450)
    .attr("height", 12)
    .attr("fill", "url(#legend-colors)");

  const legendAxis = legend.append("g").attr("transform", "translate(0,42)");

  function drawLegend() {
    const min = colorLower;
    const max = colorUpper;
    const clamped = view === "change" && colorUpper < upper;

    if (view === "gap") {
      endText.text((d, i) =>
        i === 0
          ? measure === "gap"
            ? "Small gap"
            : "Colder"
          : measure === "gap"
            ? "Large gap"
            : "Warmer",
      );
      middleText.text("");
    } else {
      endText.text((d, i) => (i === 0 ? "Below baseline" : "Above baseline"));
      middleText.text("No change");
    }

    gradient.selectAll("stop").remove();

    for (let step = 0; step <= 10; step++) {
      const fraction = step / 10;

      gradient
        .append("stop")
        .attr("offset", fraction)
        .attr("stop-color", color()(min + fraction * (max - min)));
    }

    const legendScale = d3.scaleLinear().domain([min, max]).range([25, 475]);

    legendAxis.call(
      d3
        .axisBottom(legendScale)
        .ticks(5)
        .tickValues(
          clamped ? [min, min / 2, 0, max / 2, max] : null,
        )
        .tickFormat(
          (d) =>
            (clamped && d === min ? "≤ " : clamped && d === max ? "≥ " : "") +
            (view === "change" && d > 0 ? "+" : "") +
            d +
            "°C",
        ),
    );
  }

  const stateNames = Object.keys(abbreviations).sort();

  for (const name of stateNames) {
    const option = document.createElement("option");
    option.value = abbreviations[name];
    option.textContent = name;
    menu.append(option);
  }

  menu.value = selectedState;

  const chart = d3.select("#trend");
  const x = d3.scaleLinear().domain([1850, 2014]).range([58, 875]);
  const y = d3.scaleLinear().range([265, 20]);

  chart
    .append("g")
    .attr("transform", "translate(0,265)")
    .call(d3.axisBottom(x).ticks(7).tickFormat(d3.format("d")));

  const yAxis = chart.append("g").attr("transform", "translate(58,0)");

  const zeroLine = chart
    .append("line")
    .attr("x1", 58)
    .attr("x2", 875)
    .attr("stroke", "#9aa8ac");

  const yLabel = chart
    .append("text")
    .attr("x", 58)
    .attr("y", 12)
    .attr("font-size", 12)
    .attr("fill", "#53666c");

  chart
    .append("text")
    .attr("x", 460)
    .attr("y", 310)
    .attr("text-anchor", "middle")
    .attr("font-size", 12)
    .text("Year");

  const eras = [
    { start: 1850, end: 1879 },
    { start: 1985, end: 2014 },
  ];

  chart
    .selectAll(".era-band")
    .data(eras)
    .join("rect")
    .attr("class", "era-band")
    .attr("x", (d) => x(d.start))
    .attr("width", (d) => x(d.end) - x(d.start))
    .attr("y", 20)
    .attr("height", 245);

  const eraLines = chart
    .selectAll(".era-line")
    .data(eras)
    .join("line")
    .attr("class", "era-line")
    .attr("x1", (d) => x(d.start))
    .attr("x2", (d) => x(d.end));

  const eraLabels = chart
    .selectAll(".era-label")
    .data(eras)
    .join("text")
    .attr("class", "era-label")
    .attr("x", (d) => (x(d.start) + x(d.end)) / 2)
    .attr("text-anchor", "middle");

  const periodBand = chart
    .append("rect")
    .attr("y", 20)
    .attr("height", 245)
    .attr("fill", "#236a66")
    .attr("opacity", 0.1);

  const yearLine = chart
    .append("path")
    .attr("fill", "none")
    .attr("stroke", "#b9c4c7")
    .attr("stroke-width", 1);

  const line = chart
    .append("path")
    .attr("fill", "none")
    .attr("stroke", "#236a66")
    .attr("stroke-width", 3);

  const cursor = chart
    .append("line")
    .attr("y1", 20)
    .attr("y2", 265)
    .attr("stroke", "#182f38")
    .attr("stroke-dasharray", "4 4");

  const dot = chart
    .append("circle")
    .attr("r", 5)
    .attr("fill", "#182f38")
    .attr("stroke", "white")
    .attr("stroke-width", 1.5);

  function update() {
    tooltip.hidden = true;
    document.querySelector("#year-label").textContent = period(year);
    document.querySelector("#map-caption").textContent = mapCaption(year);
    slider.value = year;
    shapes
      .attr("fill", (d) =>
        color()(displayedValue(abbreviations[d.properties.name], year)),
      )
      .classed(
        "selected",
        (d) => abbreviations[d.properties.name] === selectedState,
      );

    const name = menu.selectedOptions[0].textContent;
    const start = year - WINDOW + 1;
    const periodGap = average(selectedState, "gap", start, year);
    document.querySelector("#hot").textContent =
      `${usualMonth(selectedState, "hot", year)} · ${average(selectedState, "hot", start, year).toFixed(1)}°C`;
    document.querySelector("#cold").textContent =
      `${usualMonth(selectedState, "cold", year)} · ${average(selectedState, "cold", start, year).toFixed(1)}°C`;
    document.querySelector("#gap").textContent = periodGap.toFixed(1) + "°C";
    document.querySelector("#gap-change").textContent = formatChange(
      periodGap - baselines[selectedState].gap,
    );
    document.querySelector("#detail-note").textContent =
      `${name} · ${period(year)}. The shaded band shows the selected 30-year period.`;

    // Personal summary: first 30 years compared with last 30 years, whatever the controls show
    const gapChange = average(selectedState, "gap", 1985, 2014) - baselines[selectedState].gap;
    const hotChange = average(selectedState, "hot", 1985, 2014) - baselines[selectedState].hot;
    const coldChange = average(selectedState, "cold", 1985, 2014) - baselines[selectedState].cold;
    document.querySelector("#you-text").innerHTML =
      `From 1850–1879 to 1985–2014, ${name}'s gap ` +
      (gapChange >= 0
        ? `<span class="up num">widened by ${bothUnits(gapChange)}</span>, like 41 other states. `
        : `<span class="down num">narrowed by ${bothUnits(gapChange)}</span>, one of only 8 states where it narrowed. `) +
      `Its hottest month warmed by <span class="num">${bothUnits(hotChange)}</span>, and its coldest month ` +
      (coldChange >= 0
        ? `warmed by <span class="num">${bothUnits(coldChange)}</span>.`
        : `<em>cooled</em> by <span class="num">${bothUnits(coldChange)}</span>.`);
    const title = `${name}: ${labels[measure].toLowerCase()}${view === "change" ? " — difference from baseline" : " over time"}`;
    document.querySelector("#detail-title").textContent = title;
    document
      .querySelector("#trend")
      .setAttribute("aria-label", title + ", 1850–2014");
    document.querySelector("#mode-note").textContent =
      view === "change"
        ? `${labels[measure]} minus ${name}'s 1850–1879 average (${baselines[selectedState][measure].toFixed(1)}°C). Zero means equal to that average, not zero temperature or gap. The first 30-year mean is zero by definition; individual years can be above or below zero.`
        : `Showing actual ${labels[measure].toLowerCase()} values (°C), matching the map. Hottest and coldest refer to monthly means, not daily extremes.`;
    const singleYears = [];
    const history = [];

    for (let chartYear = 1850; chartYear <= 2014; chartYear++) {
      singleYears.push({
        year: chartYear,
        value: singleYearValue(selectedState, chartYear),
      });
      if (chartYear >= FIRST_END) {
        history.push({
          year: chartYear,
          value: displayedValue(selectedState, chartYear),
        });
      }
    }

    const drawLine = d3
      .line()
      .x((d) => x(d.year))
      .y((d) => y(d.value));

    yearLine.attr("d", drawLine(singleYears));
    line.attr("d", drawLine(history));
    periodBand.attr("x", x(start)).attr("width", x(year) - x(start));

    const eraAverage = (d) =>
      average(selectedState, measure, d.start, d.end) -
      (view === "change" ? baselines[selectedState][measure] : 0);

    eraLines
      .attr("y1", (d) => y(eraAverage(d)))
      .attr("y2", (d) => y(eraAverage(d)));
    eraLabels

      .attr("y", (d) => (y(eraAverage(d)) < (20 + 265) / 2 ? 256 : 34))
      .text(
        (d) =>
          `${d.start}–${d.end} avg: ` +
          (view === "gap"
            ? eraAverage(d).toFixed(1) +
              "°C" +
              (d.start === 1985
                ? ` (${formatChange(longTerm[selectedState][measure])})`
                : "")
            : formatChange(eraAverage(d))),
      );
    document.querySelector("#period-summary").textContent =
      `${name} · ${labels[measure]}: 1985–2014 average minus 1850–1879 average = ${formatChange(average(selectedState, measure, 1985, 2014) - baselines[selectedState][measure])}.`;

    cursor.attr("x1", x(year)).attr("x2", x(year));
    dot.attr("cx", x(year)).attr("cy", y(displayedValue(selectedState, year)));
  }

  function setView(newView) {
    view = newView;

    const values = [];
    for (const state in annual) {
      for (let currentYear = FIRST_END; currentYear <= 2014; currentYear++) {
        values.push(displayedValue(state, currentYear));
      }
    }
    lower = measure === "gap" ? 0 : Math.floor(d3.min(values) / 5) * 5;
    upper = Math.ceil(d3.max(values) / 5) * 5;
    if (view === "change") {
      upper = Math.ceil(d3.max(values, Math.abs));
      lower = -upper;
      // A few extreme years (mostly Alaska) stretch the full range so far that
      // most states look white. Color by the range that holds 98% of the
      // values and clamp the rest to the darkest shade.
      colorUpper = Math.ceil(d3.quantile(values.map(Math.abs).sort(d3.ascending), 0.98));
      colorLower = -colorUpper;
      currentColor = d3
        .scaleDiverging(
          d3.piecewise(d3.interpolateLab, ["#79319c", "#f7f7f7", "#026025"]),
        )
        .domain([colorLower, 0, colorUpper])
        .clamp(true);
    } else {
      colorLower = lower;
      colorUpper = upper;
      currentColor = d3
        .scaleSequential(d3.interpolateYlGnBu)
        .domain([lower, upper]);
    }
    // The state chart also draws single years, which swing much further than 30-year averages
    const yearValues = [];
    for (const state in annual) {
      for (let currentYear = 1850; currentYear <= 2014; currentYear++) {
        yearValues.push(singleYearValue(state, currentYear));
      }
    }
    if (view === "change") {
      const yearLimit = Math.ceil(d3.max(yearValues, Math.abs) / 5) * 5;
      y.domain([-yearLimit, yearLimit]);
    } else {
      y.domain([
        Math.min(lower, Math.floor(d3.min(yearValues) / 5) * 5),
        Math.max(upper, Math.ceil(d3.max(yearValues) / 5) * 5),
      ]);
    }
    yLabel.text(
      view === "change"
        ? "Difference from 1850–1879 average (°C)"
        : labels[measure] + " (°C)",
    );
    document.querySelector("#map-title").textContent =
      labels[measure] +
      (view === "change" ? " — difference from baseline" : "");
    map.attr(
      "aria-label",
      `${labels[measure]} across U.S. states; ${view === "change" ? "difference from each state’s 1850–1879 average" : "actual values"}`,
    );
    mapNote.textContent =
      "Click a state to see its history in “02 / Follow one state”. The color scale stays fixed across all years for this measure and display mode. Alaska and Hawaii appear as insets. " +
      (view === "change"
        ? "Each 30-year period is compared with that state’s 1850–1879 average. Purple means below that average; green means above it. Differences beyond the ends of the legend share the darkest shade."
        : "Darker color means a larger value, not faster warming.");
    yAxis.call(
      d3
        .axisLeft(y)
        .ticks(5)
        .tickFormat((d) => (view === "change" && d > 0 ? "+" : "") + d),
    );
    zeroLine
      .attr("y1", y(0))
      .attr("y2", y(0))
      .attr("opacity", view === "change" ? 1 : 0);
    drawLegend();
    drawFindings();
    update();
  }

  function pause() {
    clearInterval(timer);
    timer = undefined;
    playButton.textContent = "Play";
  }

  slider.addEventListener("input", () => {
    pause();
    year = Number(slider.value);
    update();
  });

  menu.addEventListener("change", () => {
    selectedState = menu.value;
    update();
  });

  for (const button of viewButtons) {
    button.addEventListener("change", () => setView(button.value));
  }

  playButton.addEventListener("click", () => {
    if (timer) {
      pause();
      return;
    }
    if (year === 2014) {
      year = FIRST_END;
      update();
    }
    playButton.textContent = "Pause";
    timer = setInterval(() => {
      year += 1;
      update();
      if (year === 2014) {
        pause();
      }
    }, 70); // about 10 seconds for all 136 periods
  });

  measureMenu.addEventListener("change", () => {
    measure = measureMenu.value;
    setView(view);
  });
  measureMenu.disabled = false;
  slider.disabled = false;
  menu.disabled = false;
  playButton.disabled = false;

  for (const button of viewButtons) {
    button.disabled = false;
  }

  document.querySelector("#status").hidden = true;
  setView(view);
}

start().catch((error) => {
  document.querySelector("#status").textContent =
    "Could not load the data. Please reload the page.";
  console.error(error);
});
