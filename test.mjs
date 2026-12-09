// Runs the pure-logic <script id="logic"> block from index.html under node and asserts behavior.
import { readFileSync } from 'node:fs';
import assert from 'node:assert';

const html = readFileSync(new URL('./index.html', import.meta.url), 'utf8');
const code = html.match(/<script id="logic">([\s\S]*?)<\/script>/)[1];
const api = new Function(code + ';return { parseCron, findTriggers, resolveTz, wallParts, offsetMin, gmtLabel, PLACES };')();

const sortSet = s => [...s].sort((a, b) => a - b);
const T = (name, fn) => { fn(); console.log('ok -', name); };

T('field parsing', () => {
  assert.deepEqual(sortSet(api.parseCron('*/15 * * * *').min), [0, 15, 30, 45]);
  assert.deepEqual(sortSet(api.parseCron('5/15 * * * *').min), [5, 20, 35, 50]);
  assert.deepEqual(sortSet(api.parseCron('0 9 * * mon-fri').dow), [1, 2, 3, 4, 5]);
  assert.deepEqual(sortSet(api.parseCron('0 0 1 */2 *').mon), [1, 3, 5, 7, 9, 11]);
  assert.deepEqual(sortSet(api.parseCron('0 9 1,15 jan *').mon), [1]);
  assert.deepEqual(sortSet(api.parseCron('30 */6 * * *').hour), [0, 6, 12, 18]);
  assert.ok(!api.parseCron('0 9 * * *').error);
  assert.match(api.parseCron('61 * * * *').error, /minute/);
  assert.match(api.parseCron('* * * *').error, /5 fields/);
  assert.match(api.parseCron('*/0 * * * *').error, /minute/);
  assert.match(api.parseCron('*/2/3 * * * *').error, /minute/);
});

T('dow 7 == sunday', () => {
  assert.ok(api.parseCron('0 0 * * 7').dow.has(0));
  assert.ok(api.parseCron('0 0 * * sun').dow.has(0));
});

T('CRON_TZ / TZ prefix', () => {
  assert.equal(api.parseCron('CRON_TZ=Asia/Dhaka 0 9 * * *').tz, 'Asia/Dhaka');
  assert.equal(api.parseCron('TZ=America/New_York 0 9 * * *').tz, 'America/New_York');
  assert.equal(api.parseCron('0 9 * * *').tz, null);
});

T('macros', () => {
  const c = api.parseCron('@monthly');
  assert.deepEqual(sortSet(c.dom), [1]);
  assert.deepEqual(sortSet(c.min), [0]);
});

T('restricted dom + dow are OR-ed', () => {
  // 30 4 1,15 * 5 — jan 2026: jan1(Thu,dom), jan2(Fri,dow), jan15(Thu,dom)
  const out = api.findTriggers(api.parseCron('30 4 1,15 * 5'), 'UTC', Date.UTC(2026, 0, 1), 8 * 864e5, 100);
  assert.deepEqual(out, [Date.UTC(2026, 0, 1, 4, 30), Date.UTC(2026, 0, 2, 4, 30)]);
});

T('cron timezone shifts firing instants (12:00 Dhaka = 06:00 UTC)', () => {
  const out = api.findTriggers(api.parseCron('0 12 * * *'), 'Asia/Dhaka', Date.UTC(2026, 0, 1), 2 * 864e5, 10);
  assert.deepEqual(out, [Date.UTC(2026, 0, 1, 6, 0), Date.UTC(2026, 0, 2, 6, 0)]);
  // same expression in UTC
  const out2 = api.findTriggers(api.parseCron('0 12 * * *'), 'UTC', Date.UTC(2026, 0, 1), 2 * 864e5, 10);
  assert.deepEqual(out2, [Date.UTC(2026, 0, 1, 12, 0), Date.UTC(2026, 0, 2, 12, 0)]);
});

T('monthly cron absent from a 24h window', () => {
  const out = api.findTriggers(api.parseCron('0 0 1 * *'), 'UTC', Date.UTC(2026, 0, 2), 864e5, 10);
  assert.deepEqual(out, []);
});

T('seconds cron', () => {
  const out = api.findTriggers(api.parseCron('*/30 * * * * *'), 'UTC', Date.UTC(2026, 0, 1, 0, 0, 0), 60000, 100);
  assert.deepEqual(out, [Date.UTC(2026, 0, 1, 0, 0, 0), Date.UTC(2026, 0, 1, 0, 0, 30)]);
  // mid-minute start includes :30 of current minute and excludes >= end
  const out2 = api.findTriggers(api.parseCron('*/30 * * * * *'), 'UTC', Date.UTC(2026, 0, 1, 0, 0, 15), 60000, 100);
  assert.deepEqual(out2, [Date.UTC(2026, 0, 1, 0, 0, 30), Date.UTC(2026, 0, 1, 0, 1, 0)]);
});

T('timezone input', () => {
  assert.equal(api.resolveTz('GMT+6').ok, 'Etc/GMT-6');
  assert.equal(api.resolveTz('UTC+6').ok, 'Etc/GMT-6');
  assert.equal(api.resolveTz('GMT-5').ok, 'Etc/GMT+5');
  assert.equal(api.resolveTz('GMT+06').ok, 'Etc/GMT-6');
  assert.equal(api.resolveTz('gmt').ok, 'UTC');
  assert.equal(api.resolveTz('GMT+0').ok, 'UTC');
  assert.ok(api.resolveTz('GMT+5:30').err);
  assert.equal(api.resolveTz('Asia/Dhaka').ok, 'Asia/Dhaka');
  assert.equal(api.resolveTz('asia/dhaka').ok, 'Asia/Dhaka');
  assert.equal(api.resolveTz('dhaka').ok, 'Asia/Dhaka');
  assert.equal(api.resolveTz('new york').ok, 'America/New_York');
  assert.equal(api.resolveTz('lima').ok, 'America/Lima');
  assert.ok(api.resolveTz('asia').err);       // ambiguous
  assert.ok(api.resolveTz('nowhere').err);    // unknown
});

T('countries and cities', () => {
  assert.equal(api.resolveTz('Honduras').ok, 'America/Tegucigalpa');
  assert.equal(api.resolveTz('bangladesh').ok, 'Asia/Dhaka');
  assert.equal(api.resolveTz('Montréal').ok, 'America/Toronto');
  assert.equal(api.resolveTz('san  francisco').ok, 'America/Los_Angeles');
  assert.equal(api.resolveTz('India').ok, 'Asia/Kolkata');   // was ambiguous with Indian/*
  assert.match(api.resolveTz('Canada').err, /several timezones.*Toronto/);
  for (const zs of api.PLACES.values()) for (const z of zs) new Intl.DateTimeFormat('en', { timeZone: z }); // throws if invalid
});

T('offset math', () => {
  const at = Date.UTC(2026, 0, 1, 3, 0);
  assert.equal(api.wallParts(at, 'Etc/GMT-6').hour, 9);
  assert.equal(api.offsetMin('Etc/GMT-6', at), 360);
  assert.equal(api.gmtLabel(api.offsetMin('Asia/Dhaka', at)), 'GMT+6');
  assert.equal(api.gmtLabel(330), 'GMT+5:30');
  assert.equal(api.gmtLabel(0), 'UTC');
  assert.equal(api.gmtLabel(-300), 'GMT-5');
});
