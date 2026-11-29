# ShopLedger repository instructions

## Architecture
- Consult docs/architecture.svg when analyzing or changing the application's architecture.
- Node.js and Express 4 serve a browser UI built with HTML, CSS, and JavaScript.
- server.js serves public/ and mounts routers from routes/.
- routes/ handles request parsing, response status, and calls to business logic in lib/.
- lib/ contains the order, inventory, pricing, coupon, tax, invoice, ledger, date, report, and JSON-store logic.
- data/db.json is the application's JSON data store.

## Coding conventions
- Match the existing JavaScript style: CommonJS require/module.exports, semicolons, single quotes, and two-space indentation.
- Use descriptive lower camelCase function and variable names and lowercase module filenames.
- Preserve data/db.json's formatted structure if fixtures are edited.

## Commands
- Start the app with npm start.
- Run tests with npm test, which uses Node.js's built-in node:test runner.

## Testing and change rules
- Write characterization tests before changing behavior.
- Keep behavior changes focused on the module covered by the ticket; include only the related tests and necessary configuration or documentation.
- Tests must use in-memory data and must never read or write data/db.json.
- For billing, tax, stock, or ledger changes, manually verify representative success and error cases on a disposable copy. Do not leave test transactions in data/db.json.
- Add no dependencies.
- Do not commit package-lock.json for this workshop.

## Configuration and data safety
- config.js contains shop details and an admin key; data/db.json contains application records.
- Do not add real credentials or customer data to commits.
- Use a disposable copy or backup when exercising write or reset endpoints.

## Commits and pull requests
- Keep commits focused, with short imperative or descriptive subjects.
- Pull requests should explain the user-visible change, note affected API or data behavior, link the relevant issue, and include screenshots for UI changes.
- State the checks performed and any manual verification.
