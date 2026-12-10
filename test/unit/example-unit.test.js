// Stays CommonJS: `pnpm test` runs it with the current Node test runner config.
const { describe, it } = require('node:test');
const assert = require('node:assert');

describe('Example Unit Tests', () => {
  it('placeholder - add your unit tests here', () => {
    assert.strictEqual(true, true);
  });
});
