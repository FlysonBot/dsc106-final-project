// Scroll-driven story at the top of the page.
// The map stays pinned while the story cards scroll past; each card sets what the map shows.
// Every map value is a 30-year average, compared with the state's own 1850–1879 average.

const STORY_FIRST = 1850;
const STORY_LAST = 2014;
const STORY_WINDOW = 30;
const BASE_END = STORY_FIRST + STORY_WINDOW - 1; // 1879, last year of the comparison period
const greenPurple = d3.piecewise(d3.interpolateLab, ["#79319c", "#f7f7f7", "#026025"]);

// What the map shows at each story step. year = last year of the 30-year period.
const STEPS = {
  gap: { measure: "gap", view: "actual", year: STORY_LAST, labels: { MN: "40.2°C", HI: "2.5°C" } },
  expect: { measure: "gap", view: "change", year: BASE_END, labels: {} },
  widen: { measure: "gap", view: "change", year: STORY_LAST, animate: true, labels: { MT: "+2.8", AK: "−4.1" } },
  hot: { measure: "hot", view: "change", year: STORY_LAST, labels: {} },
  cold: { measure: "cold", view: "change", year: STORY_LAST, labels: { MO: "−1.9", ND: "−1.8", IL: "−1.7" } },
  exception: {
    measure: "gap",
    view: "change",
    year: STORY_LAST,
    focus: ["AK", "VT", "MA", "NH", "NY", "ME", "CT", "RI"],
    labels: { AK: "−4.1" },
  },
};
const MEASURE_NAME = { gap: "Annual gap", hot: "Hottest month", cold: "Coldest month" };

// Size a label's white tag to its text. getBBox needs a rendered page, so fall back to an estimate.
function fitTag(g) {
  const text = g.select("text").node();
  let box;
  try {
    box = text.getBBox();
  } catch {
    const width = text.textContent.length * 9;
    box = { x: -width / 2, y: -12, width: width, height: 16 };
  }
  g.select("rect")
    .attr("x", box.x - 7)
    .attr("y", box.y - 3)
    .attr("width", box.width + 14)
    .attr("height", box.height + 6)
    .attr("rx", 6);
}

async function startStory() {
  const [rows, geography] = await dataReady;
  const years = STORY_LAST - STORY_FIRST + 1;

  // series[measure][state] = one value per year
  const abbreviations = {};
  const hot = {};
  const cold = {};
  for (const row of rows) {
    const i = row.year - STORY_FIRST;
    abbreviations[row.name] = row.state;
    if (!hot[row.state]) {
      hot[row.state] = new Array(years).fill(-Infinity);
      cold[row.state] = new Array(years).fill(Infinity);
    }
    hot[row.state][i] = Math.max(hot[row.state][i], row.temp);
    cold[row.state][i] = Math.min(cold[row.state][i], row.temp);
  }
  const series = { gap: {}, hot: hot, cold: cold };
  for (const state in hot) {
    series.gap[state] = hot[state].map((h, i) => h - cold[state][i]);
  }

  // Running totals make every 30-year average a single subtraction
  const totals = {};
  const baseline = {};
  for (const measure in series) {
    totals[measure] = {};
    baseline[measure] = {};
    for (const state in series[measure]) {
      const running = [0];
      for (const v of series[measure][state]) running.push(running[running.length - 1] + v);
      totals[measure][state] = running;
      baseline[measure][state] = running[STORY_WINDOW] / STORY_WINDOW;
    }
  }
  function value(measure, state, year, view) {
    const end = year - STORY_FIRST + 1;
    const avg = (totals[measure][state][end] - totals[measure][state][end - STORY_WINDOW]) / STORY_WINDOW;
    return view === "change" ? avg - baseline[measure][state] : avg;
  }

  // ---------- map ----------
  const features = topojson
    .feature(geography, geography.objects.states)
    .features.filter((f) => abbreviations[f.properties.name]);
  const projection = d3.geoAlbersUsa().fitExtent(
    [
      [10, 10],
      [950, 550],
    ],
    { type: "FeatureCollection", features: features },
  );
  const path = d3.geoPath(projection);
  const map = d3.select("#story-map");
  const shapes = map.selectAll("path").data(features).join("path").attr("class", "state").attr("d", path);
  const labelLayer = map.append("g");
  const centroid = {};
  for (const f of features) centroid[abbreviations[f.properties.name]] = path.centroid(f);

  const legend = d3.select("#story-legend");
  const gradient = legend.append("defs").append("linearGradient").attr("id", "story-legend-colors");
  legend
    .append("rect")
    .attr("x", 30)
    .attr("y", 18)
    .attr("width", 460)
    .attr("height", 10)
    .attr("fill", "url(#story-legend-colors)");
  const legendAxis = legend.append("g").attr("transform", "translate(0,28)");
  const legendLeft = legend.append("text").attr("x", 30).attr("y", 12).attr("font-size", 12);
  const legendRight = legend
    .append("text")
    .attr("x", 490)
    .attr("y", 12)
    .attr("font-size", 12)
    .attr("text-anchor", "end");

  function draw(step, year) {
    const { measure, view } = step;
    const color =
      view === "change"
        ? d3.scaleDiverging(greenPurple).domain([-3, 0, 3]).clamp(true)
        : d3.scaleSequential(d3.interpolateYlGnBu).domain([0, 45]);

    let above = 0;
    shapes
      .attr("fill", (d) => {
        const v = value(measure, abbreviations[d.properties.name], year, view);
        if (v > 0) above++;
        return color(v);
      })
      .classed("dim", (d) => step.focus && !step.focus.includes(abbreviations[d.properties.name]));

    // legend
    const [low, high] = [color.domain()[0], color.domain().at(-1)];
    gradient
      .selectAll("stop")
      .data(d3.range(0, 1.01, 0.1))
      .join("stop")
      .attr("offset", (t) => t)
      .attr("stop-color", (t) => color(low + t * (high - low)));
    legendAxis.call(
      d3
        .axisBottom(d3.scaleLinear().domain([low, high]).range([30, 490]))
        .ticks(6)
        .tickFormat((d) => (view === "change" && d > 0 ? "+" : "") + d + "°C"),
    );
    const words =
      view === "actual"
        ? ["Small gap", "Large gap"]
        : measure === "gap"
          ? ["◀ Gap narrowed", "Gap widened ▶"]
          : ["◀ Colder", "Warmer ▶"];
    legendLeft.text(words[0]);
    legendRight.text(words[1]);

    // text around the map
    const start = year - STORY_WINDOW + 1;
    const which = measure === "hot" ? "hottest" : "coldest";
    d3.select("#story-map-window").text(`${start}–${year}`);
    d3.select("#story-map-title").text(MEASURE_NAME[measure] + (view === "change" ? ": change since 1850–1879" : ""));
    d3.select("#story-map-caption").text(
      view === "actual"
        ? `Each state's average annual gap over ${start}–${year}, calculated as its hottest month minus its coldest month.`
        : measure === "gap"
          ? `Each state's average gap over ${start}–${year}, compared with its own average gap over 1850–1879.`
          : `How much warmer or colder each state's ${which} month was over ${start}–${year} than over 1850–1879.`,
    );
    d3.select("#story-map-count").html(
      view === "actual"
        ? ""
        : year === BASE_END
          ? "No change yet. 1850–1879 is the starting point for every comparison."
          : measure === "gap"
            ? `<span class="up num">${above} wider</span> · <span class="down num">${50 - above} narrower</span>`
            : `<span class="up num">${above} warmer</span> · <span class="down num">${50 - above} colder</span>`,
    );

    // labels appear only on the final frame of a step
    const labels = year === step.year ? Object.entries(step.labels) : [];
    labelLayer
      .selectAll("g.tag")
      .data(labels, (d) => d[0])
      .join((enter) => {
        const g = enter.append("g").attr("class", "tag");
        g.append("rect");
        g.append("text").attr("y", 5);
        return g;
      })
      .attr("transform", (d) => `translate(${centroid[d[0]][0]},${centroid[d[0]][1]})`)
      .each(function (d) {
        const g = d3.select(this);
        g.select("text").text(d[0] + " " + d[1]);
        fitTag(g);
      });
  }

  let timer;
  function show(stepName) {
    const step = STEPS[stepName];
    if (timer) timer.stop();
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (step.animate && !reduceMotion) {
      // play the 30-year period forward from 1850–1879 to 1985–2014, one year every 45 ms
      const startTime = d3.now();
      timer = d3.interval(() => {
        const year = Math.min(STORY_LAST, BASE_END + Math.floor((d3.now() - startTime) / 45));
        draw(step, year);
        if (year === STORY_LAST) timer.stop();
      }, 30);
    } else {
      draw(step, step.year);
    }
  }

  // Switch to a step when its card crosses the middle of the screen
  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        d3.selectAll(".step").classed("active", false);
        entry.target.classList.add("active");
        show(entry.target.dataset.step);
      }
    },
    { rootMargin: "-45% 0px -45% 0px" },
  );
  document.querySelectorAll(".step").forEach((el) => observer.observe(el));
  d3.selectAll("[data-replay]").on("click", () => show("widen"));
  show("gap");

  // Intro: the first card fades in over the centered map and holds so it can be read,
  // then the card moves left while the map moves right into the side-by-side layout.
  const intro = document.querySelector(".step-intro");
  const introCard = intro.querySelector(".card");
  const scrolly = document.querySelector(".scrolly");
  const mapBox = document.querySelector(".graphic-inner");
  const clamp = (v) => Math.max(0, Math.min(1, v));
  function layout() {
    if (window.innerWidth <= 820) {
      mapBox.style.width = mapBox.style.marginLeft = introCard.style.transform = "";
      return;
    }
    const vh = window.innerHeight;
    // Progress starts once the card reaches its pinned spot (top: 32vh), so it never moves while fading in.
    // Phases: fade in 0–15%, hold 15–60%, move 60–100%.
    const progress = clamp((vh * 0.32 - intro.getBoundingClientRect().top) / (vh * 1.8));
    const fade = clamp(progress / 0.15);
    const move = d3.easeCubicInOut(clamp((progress - 0.6) / 0.4));
    const width = scrolly.clientWidth;
    // Keep the whole map panel on screen: about 190px of text and legend sit around a 960x560 map
    const fitHeight = ((vh * 0.92 - 190) * 960) / 560;
    // Start: wide and centered. End: right-aligned, leaving room for the cards plus a gap.
    const gap = 48;
    const startWidth = Math.min(width * 0.8, fitHeight);
    const endWidth = Math.min(width - introCard.offsetWidth - gap, fitHeight);
    const mapWidth = startWidth + (endWidth - startWidth) * move;
    const startLeft = (width - startWidth) / 2;
    const endLeft = width - endWidth;
    mapBox.style.width = mapWidth + "px";
    mapBox.style.marginLeft = startLeft + (endLeft - startLeft) * move + "px";
    introCard.style.opacity = fade;
    introCard.style.transform = `translateX(${((width - introCard.offsetWidth) / 2) * (1 - move)}px)`;
  }
  let pending = false;
  function onScroll() {
    if (pending) return;
    pending = true;
    requestAnimationFrame(() => {
      pending = false;
      layout();
    });
  }
  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("resize", onScroll);
  layout();
}

startStory().catch((error) => {
  document.querySelector("#status").textContent = "Could not load the data. Please reload the page.";
  document.querySelector("#status").hidden = false;
  console.error(error);
});
