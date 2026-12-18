const { defineConfig } = require('@playwright/test');

module.exports = defineConfig({
  testDir: './tests/integration',
  workers: 1,
  reporter: 'list',
  projects: [
    { name: 'API Tests', testMatch: '**/*.api.test.js' }
  ]
});
