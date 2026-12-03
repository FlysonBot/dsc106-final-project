// Loads the temperature table and the state shapes once.
// story.js and main.js both wait on this same promise, so the CSV is fetched only once.
const dataReady = Promise.all([
  d3.csv("data/state_monthly_tas.csv", function (row) {
    return {
      name: row.state,
      state: row.abbr,
      year: Number(row.year),
      month: Number(row.month),
      temp: Number(row.temp_c),
    };
  }),
  d3.json("states-10m.json"),
]);
