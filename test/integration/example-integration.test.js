// Stays CommonJS: `pnpm test` runs it with the current Node test runner config.
const { describe, it } = require('node:test');
const assert = require('node:assert');

describe('Example Integration Tests', () => {
  it('placeholder - add your integration tests here', () => {
    assert.strictEqual(true, true);
  });
});
