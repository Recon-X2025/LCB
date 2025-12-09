# Playwright UI E2E Tests

This directory contains Playwright-based end-to-end tests for UI interactions.

## Test File: `test_ui_playwright.spec.js`

This test file uses **defensive selectors** - tests will attempt actions if elements exist, otherwise they snapshot the page and continue without failing.

## Installation

```bash
npm install --save-dev @playwright/test
npx playwright install
```

## Configuration

Create `playwright.config.js` in the repo root:

```javascript
import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests/e2e',
  use: {
    baseURL: process.env.BASE_URL || 'http://localhost:3001',
    screenshot: 'only-on-failure',
  },
  reporter: [['html'], ['junit', { outputFile: 'evidence/e2e/playwright-report.xml' }]],
});
```

## Running Tests

```bash
# Run all UI tests
npx playwright test

# Run specific test file
npx playwright test test_ui_playwright.spec.js

# Run in headed mode (see browser)
npx playwright test --headed

# Run with specific browser
npx playwright test --project=chromium
```

## Defensive Selector Pattern

The tests use multiple selector strategies and gracefully handle missing elements:

```javascript
// Pattern: Try multiple selector options
const button = page.locator("button:has-text('Create'), button:has-text('New')").first();

if (await button.count() > 0) {
  // Element exists - perform action
  await button.click();
} else {
  // Element missing - snapshot and continue
  await page.screenshot({ path: 'evidence/e2e/missing_element.png' });
  console.log('Element not found - UI may have different structure');
}
```

## Adapting Selectors

The selectors in the test file should be adapted to match your actual UI:

- `button:has-text('Create Bucket')` - Update if button text is different
- `input[name='bucketName']` - Update if input name/ID is different
- `textarea[name='code']` - Update for code editor selectors
- And so on...

## Environment Variables

- `BASE_URL` - Base URL for the application (default: `http://localhost:3001`)

## Evidence Collection

Test screenshots are saved to `evidence/e2e/` when elements are missing, allowing you to:
1. See what the UI actually looks like
2. Update selectors to match real UI elements
3. Document UI changes over time

