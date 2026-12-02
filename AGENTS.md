# Repository Guidelines

## Project Structure

This is a small Express application. `server.js` wires the HTTP app; `routes/` contains API endpoints; `lib/` holds pricing, tax, inventory, order, invoice, and ledger logic. The browser client lives in `public/` (`index.html`, `css/`, and `js/`). Runtime JSON data is in `data/db.json`.

## Development

- `npm start` runs the server on port 3000. Set `PORT` to use another port.
- `node --test` runs the repository tests.
- The project has no build step or formatter configured. It uses Node.js and CommonJS modules, with Express and body-parser as runtime dependencies.

## Style and Naming

Follow the existing JavaScript style: two-space indentation, semicolons, single-quoted strings, and CommonJS `require`/`module.exports`. Use descriptive lower camel case for functions and variables. Keep route handlers in `routes/` and reusable business logic in `lib/`.

## Tests

Use Node's built-in `node:test` and `node:assert/strict`; name test files `*.test.js` under `test/`. Keep fixtures in memory unless a test specifically needs a separate temporary data store. Run `node --test` before submitting changes.

## Data and Configuration

Configuration is centralized in `config.js`; tax slabs and coupon rules feed shared pricing logic. Do not edit `data/db.json` for tests or examples. Keep generated backups and temporary database files out of commits.

## Commits and Pull Requests

Recent commits use short, imperative summaries (for example, `support hsn gst slabs`). Keep commits focused. Pull requests should explain the behavior change, link the issue, list test results, and include screenshots when changing the browser UI.
