// Run with: node --test
const test = require('node:test'), assert = require('node:assert/strict');
const pace = require('./pace.js');
test('pace line', () => {
  for (const [used, elapsed, want] of [
    [0.6, 0.01, null], [0, null, null], [0, 0.5, 'ok'], [0.45, 0.5, 'ok'], [0.46, 0.5, 'close'],
    [0.5, 0.5, 'close'], [0.51, 0.5, 'over'], [0.99, 0.995, 'close'], [0.6, 0.02, 'over'], [1, 0.01, 'reached'], [1, 1, 'reached'],
  ]) assert.equal(pace(used, elapsed), want, `${used} used, ${elapsed} elapsed`);
});
