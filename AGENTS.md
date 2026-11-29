# Repository Guidelines

## Project Structure & Module Organization

ShopLedger is an Express app for wholesale and retail billing, inventory, and the customer credit ledger (khata). `server.js` serves the browser UI and mounts the routers in `routes/` under `/api`. Put business logic and persistence in `lib/`, alongside the existing pricing, tax, inventory, ledger, and reporting modules. The browser UI lives in `public/index.html`, `public/js/`, and `public/css/`. Application defaults live in `config.js`. The tracked `data/db.json` contains sample records and doubles as the live local store.

## Build, Test, and Development Commands

- `npm install` installs the Node.js dependencies.
- `npm start` runs `node server.js` directly. Open `http://localhost:3000`, or set the `PORT` environment variable before starting to use another port.
- `npm test` runs the regression suite with Node.js's built-in test runner.

Run one server per database file. Set `SHOPLEDGER_DB_FILE` to an existing disposable JSON copy for write tests. Stop the server with Ctrl+C to release its lock. After a crash, check the PID in the adjacent `.lock` file and verify that the previous server has stopped before removing the stale lock.

## Coding Style & Naming Conventions

Follow the surrounding JavaScript style. Use two-space indentation, single quotes, semicolons, and camelCase identifiers such as `customerId`. Use CommonJS (`require`, `module.exports`, or `exports`) for server modules. Match the existing lowercase filenames, such as `routes/orders.js`. The repository has no configured formatter or linter.

## Testing Guidelines

Place regression tests in `test/*.test.js` and run `npm test`. Start the app and verify the affected browser flow and API responses. For an order change, check the order history and any related stock or ledger updates. Use a disposable checkout for flows that write to `data/db.json` so local test records stay out of your diff.

## Commit & Pull Request Guidelines

Follow the Git history with short, lowercase commit subjects, such as `add invoice print view`. In pull requests, summarize the behavior change, list what you tested and how, and link any related issue. Include screenshots for visible UI changes.
