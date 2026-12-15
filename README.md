# ShopLedger

ShopLedger stores application data in `data/db.json` and serves its POS interface locally.

## Run securely

Set `SHOPLEDGER_ADMIN_KEY` to a long, private value before starting the app. The browser will request HTTP Basic credentials when it first calls an API or opens an invoice. Use any username and the configured key as the password. Do not expose this app over an untrusted network without HTTPS.

For example, in a shell for a local session:

```sh
SHOPLEDGER_ADMIN_KEY='replace-with-a-private-value' npm start
```

No key is shipped in the source. Without the environment variable, data endpoints return HTTP 503.

## Checks

Run `npm test` for the local regression checks. They use Node's built-in `assert` module and require no additional packages.
