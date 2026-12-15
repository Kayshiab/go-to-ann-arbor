// Lamp: the season, by Ann Arbor's date. The trees (trees.js: fall color, leaf fall, bare winter crowns, blossom and
// leaf-out) and the lawns (tsl-materials.js: dormant straw in winter) take the day of the year from here, as they're
// made and again whenever main.js's watchDate sees the date turn over (refreshSeason), so a session left running
// past midnight changes in place. Nothing here runs per frame.
//
// The toolbar can choose a seasonal date for the session. A ?season date can
// still set the starting season for previews.
const annArborDate = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Detroit' });
const PRESET_DATES = { spring: '05-01', summer: '07-15', fall: '10-27', winter: '01-15' };
let asked = null;
try { asked = new URLSearchParams(location.search).get('season'); } catch { /* no page address */ }
const askedYMD = /^(\d{4}-)?\d{2}-\d{2}$/.test(asked || '') ? (asked.length === 5 ? `${new Date().getFullYear()}-${asked}` : asked) : null;
let choice = askedYMD ? null : 'live';
const seasonChoice = () => choice;

// The day of the year (0 on January 1) of 'YYYY-MM-DD'
function dayOfYear(ymd) {
  const [y, m, d] = ymd.split('-').map(Number);
  return (Date.UTC(y, m - 1, d) - Date.UTC(y, 0, 1)) / 864e5;
}
const seasonDay = () => dayOfYear(seasonDate());

function seasonDate() {
  if (choice === null) return askedYMD;
  const today = annArborDate();
  return choice === 'live' ? today : `${today.slice(0, 4)}-${PRESET_DATES[choice]}`;
}
const seasonHour = () => choice === 'live' ? +new Date().toLocaleTimeString('en-GB', { timeZone: 'America/Detroit', hour: '2-digit', hourCycle: 'h23' }).slice(0, 2) : null;

function setSeasonChoice(next) {
  if (next === choice || (next !== 'live' && !Object.hasOwn(PRESET_DATES, next))) return false;
  choice = next;
  return refreshSeason(true);
}

let current = seasonDay();
const listeners = [];
// `fn(day)` now and on each new day
function onSeason(fn) {
  listeners.push(fn);
  fn(current);
}
// Looks at the date again; the listeners hear of a new day
function refreshSeason(force = false) {
  const day = seasonDay();
  if (!force && day === current) return false;
  current = day;
  for (const fn of listeners) fn(day);
  return true;
}

export { onSeason, refreshSeason, seasonChoice, setSeasonChoice, seasonDay, seasonDate, seasonHour, dayOfYear };
