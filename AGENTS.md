# ShopLedger contributor guidance

- Stack: Node.js/CommonJS, Express 4, plain browser JavaScript, and JSON file persistence.
- `routes/` contains HTTP handlers; `lib/` contains business logic; `public/` contains the UI; `config.js` contains runtime and business settings; `data/db.json` is the local data store.
- Run the app with `npm start`. Run the built-in test suite with `node --test`. `npm test` is currently only a placeholder.
- Add characterization tests before changing existing behavior. For bug fixes, demonstrate regression tests failing before the production change.
- Keep changes minimal and scoped to the selected issue. Do not add dependencies unless essential.
- Tests must use isolated in-memory fixtures. Never modify or run state-changing behavior against `data/db.json`.
- Do not change unrelated modules or behavior.
