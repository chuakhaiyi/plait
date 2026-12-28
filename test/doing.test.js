const test = require('node:test'), assert = require('node:assert/strict'), { doing } = require('../ui/doing');
const say = (name, t) => { const d = doing({ name, t }); return `${d.now} ${d.what}`.trim(); };
test('steps are told in words, whatever the program calls its tools', () => {
  for (const [n, t, want] of [['Read', 'C:\\a\\b.js', 'Reading b.js'], ['view file', 'src/week.css', 'Reading week.css'], ['Bash', 'npm test', 'Running npm test'], ['Command', '"C:\\x\\pwsh.exe" -NoProfile -Command dir', 'Running dir'], ['mcp__plait__run_agents', 'x', 'Opening threads'], ['plait: recall', 'x', 'Looking in the memory'], ['WebFetch', 'https://www.a.com/x', 'Opening a.com']]) assert.equal(say(n, t), want, n);
  assert.match(say('SomethingNew', 'x'), /SomethingNew/); assert.equal(typeof say('', undefined), 'string');
});
