/* global t, locale */
// When an automation runs. The page and the engine both use this file, so that both say and count the same.
// { days: ['mon'], at: '08:00' } (no days: every day), { every_hours: 2 }, { date: '2026-12-30', at: '17:00' }, or {} for only by hand.
const _t = (s, v) => typeof t === 'function' ? t(s, v) : (v ? String(s).replace(/\{(\w+)\}/g, (m, k) => v[k] ?? m) : s);
const _loc = () => typeof locale === 'function' ? locale() : [];
const DAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'], two = n => String(n).padStart(2, '0');
const dateOf = d => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
function cleanWhen(w, now = Date.now()) {
  if (!w || typeof w !== 'object') return {};
  if (w.in_minutes > 0) { const d = new Date(now + Math.max(1, Math.min(w.in_minutes, 525600)) * 60000); return { date: dateOf(d), at: `${two(d.getHours())}:${two(d.getMinutes())}` }; }
  if (w.every_hours) { const n = Number(w.every_hours); if (!(n >= .5 && n <= 168)) throw new Error(_t('Choose between half an hour and 168 hours.')); return { every_hours: n }; }
  const days = DAYS.filter(d => Array.isArray(w.days) && w.days.includes(d)); if (!w.at && !w.date && !days.length) return {};
  const t = String(w.at || '').trim().match(/^([01]?\d|2[0-3])[:.]([0-5]\d)$/); if (!t) throw new Error(_t('Write the time like 08:00 or 17:30.'));
  const at = `${two(t[1])}:${t[2]}`;
  if (w.date) { const m = String(w.date).match(/^(\d{4})-(\d\d)-(\d\d)$/); if (!m || dateOf(new Date(+m[1], m[2] - 1, +m[3])) !== w.date) throw new Error(_t('Write the date like 2026-12-30.')); return { date: w.date, at }; }
  return { days: days.length === 7 ? [] : days, at };
}
function nextRun(w, from = Date.now()) {
  if (w.every_hours) return from + w.every_hours * 3600000;
  if (!w.at) return null; const [h, m] = w.at.split(':').map(Number);
  if (w.date) { const [y, o, d] = w.date.split('-').map(Number), t = new Date(y, o - 1, d, h, m).getTime(); return t > from ? t : null; }
  for (let i = 0; i <= 7; i++) { const d = new Date(from); d.setDate(d.getDate() + i); d.setHours(h, m, 0, 0); if (d > from && (!w.days.length || w.days.includes(DAYS[d.getDay()]))) return d.getTime(); }
  return null;
}
function sayWhen(w) {
  if (w.every_hours) return w.every_hours === 1 ? _t('Every hour') : w.every_hours === .5 ? _t('Every half hour') : _t('Every {n} hours', { n: w.every_hours });
  if (!w.at) return _t('When you press Run');
  const loc = _loc(), [h, m] = w.at.split(':'), time = new Date(2024, 0, 7, h, m).toLocaleTimeString(loc, { hour: '2-digit', minute: '2-digit' });
  if (w.date) return _t('{date} at {time}', { date: new Date(w.date + 'T00:00').toLocaleDateString(loc, { weekday: 'short', day: 'numeric', month: 'short' }), time });
  const d = w.days.join(); if (!d) return _t('Every day at {time}', { time }); if (d === 'mon,tue,wed,thu,fri') return _t('Every weekday at {time}', { time }); if (d === 'sun,sat') return _t('Every weekend at {time}', { time });
  if (w.days.length === 6) return _t('Every day but {day} at {time}', { day: new Date(2024, 0, 7 + DAYS.findIndex(x => !w.days.includes(x))).toLocaleDateString(loc, { weekday: 'long' }), time });
  const names = [...w.days].sort((a, b) => (DAYS.indexOf(a) + 6) % 7 - (DAYS.indexOf(b) + 6) % 7).map(x => new Date(2024, 0, 7 + DAYS.indexOf(x)).toLocaleDateString(loc, { weekday: w.days.length > 2 ? 'short' : 'long' }));
  const days = !loc.length || loc.startsWith('en') ? `${names.length > 1 ? names.slice(0, -1).join(', ') + ' and ' : ''}${names.at(-1)}` : new Intl.ListFormat(loc, { style: 'long', type: 'conjunction' }).format(names);
  return _t('Every {days} at {time}', { days, time });
}
// What someone typed as a time, as minutes since midnight. pm says which half of the day a plain "8" means; leave it out on a 24-hour clock.
function readTime(text, pm) {
  const t = String(text).trim().match(/^(\d{1,2})(?:[:.]?(\d\d))?\s*(?:([ap])\.?m\.?)?$/i); if (!t) return null;
  let h = +t[1]; const m = +(t[2] || 0), half = t[3] ? t[3].toLowerCase() === 'p' : pm; if (h > 23 || m > 59 || (t[3] && (h < 1 || h > 12))) return null;
  if (h > 0 && h < 13 && half !== undefined) h = h % 12 + (half ? 12 : 0);
  return h * 60 + m;
}
if (typeof module !== 'undefined') module.exports = { cleanWhen, nextRun, sayWhen, readTime };
