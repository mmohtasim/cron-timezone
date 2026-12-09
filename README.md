# Cron × timezone timeline

A single HTML page that shows when a cron expression actually fires, side by side in UTC, your local time and whatever other timezones you add.

I built it because "0 9 * * 1-5" on a server in UTC is not 9am for the people in Dhaka, Montreal or San Pedro Sula who care about the job, and working that out by hand every time gets old.

## Running it

Open `index.html` in a browser. That's it, there's no build step and no dependencies.

If you'd rather serve it:

```sh
python3 -m http.server
```

and go to http://localhost:8000.

## Using it

- Type a cron expression, or click one of the examples under the box.
- "Timezone the job runs in" is the timezone your scheduler uses. Most servers and CI systems use UTC, so that's the default. Clicking the box lists the timezones already on your timeline; start typing to search all of them.
- Add the timezones you want to compare. You can type a country (`Honduras`), a city (`Montreal`), an IANA name (`America/Tegucigalpa`) or a whole-hour offset (`GMT+6`).
- Hover a dot on the timeline for the exact time in that row's timezone. The table below lists the next 10 runs.

Your expression, timezones and theme are kept in the browser's local storage, so they're still there next time.

### What cron syntax is supported

Standard 5-field cron (minute, hour, day of month, month, day of week), plus:

- a 6th leading field for seconds
- names like `jan` and `mon-fri`
- `@hourly`, `@daily`, `@weekly`, `@monthly`, `@yearly`
- a `CRON_TZ=Zone` or `TZ=Zone` prefix, which overrides the timezone box

When both day of month and day of week are restricted, a run happens if either one matches. That's the classic Vixie cron rule. Quartz-style extras like `L`, `W` and `#` aren't supported.

### Countries with more than one timezone

Typing `Canada`, `USA`, `Brazil` and so on gives you a short list of cities to pick from instead of guessing. Countries where nearly everyone is on one zone (Germany, China, Spain...) go straight to it.

Montreal maps to `America/Toronto`. It keeps the same clock as New York, but in the timezone database it's grouped with Toronto.

## Tests

```sh
node test.mjs
```

The test pulls the logic `<script>` out of `index.html` and runs it under Node, so the page and the tests can't drift apart.

## Updating the country list

The country to timezone table (`PLACE_DATA` in `index.html`) was generated from `/usr/share/zoneinfo/zone.tab` and `iso3166.tab`. Extra cities and country overrides are in `CITY_DATA` right below it, and they win over the generated entries. If a country changes its timezone, regenerate the table or fix that one entry by hand.
