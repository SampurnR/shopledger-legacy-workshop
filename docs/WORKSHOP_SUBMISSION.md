# ShopLedger workshop submission

## Checkpoint evidence

- **CP1 Explain:** `docs/CP1_CODEBASE_ANALYSIS.md`
- **CP2 Diagram:** `docs/ARCHITECTURE.md` (Mermaid source)
- **CP3 Characterization tests:** `docs/CP3_TEST_EVIDENCE.md`; command `node --test` initially reported 10 passed, 0 failed before production changes.
- **CP4 Fix and review:** `docs/CP4_FIX_AND_REVIEW.md`; expanded regression tests against an isolated baseline archive report 5 failures and 1 pass. Final `node --test` reports 16 passed, 0 failed, 0 skipped.
- **CP5 Pull request:** [#693 — Fix GST invoice totals and breakdowns](https://github.com/SampurnR/shopledger-legacy-workshop/pull/693); opened by `Sanjiiv-Blkst`, targets upstream `main`, begins with `Fixes #1`, and remains unmerged.

## Repository

- Fork: https://github.com/Sanjiiv-Blkst/shopledger-legacy-workshop
- Upstream: https://github.com/SampurnR/shopledger-legacy-workshop
- Issue addressed: [#1](https://github.com/SampurnR/shopledger-legacy-workshop/issues/1), “Invoice total and GST breakdown do not match what the customer was billed”
- Branch: `fix/shop-gst-invoice`
- Pull request: https://github.com/SampurnR/shopledger-legacy-workshop/pull/693

## Verification

- Setup: Node.js v24.22.3; npm v11.19.1; `npm install` completed with zero reported vulnerabilities.
- App smoke check: `npm start`; `http://localhost:3000` returned HTTP 200; server was stopped afterward.
- Tests: `node --test` — 16 passed, 0 failed, 0 skipped.
- Database safety: `data/db.json` SHA-256 remained `378042ACAEF84300A04A1B6EA043A3E279ED0969D76DC1F9DEFFD91D095CEB49`.
- CP2 diagram render was inspected in Edge; the screenshot preview was displayed in the Codex conversation and saved temporarily at `%TEMP%\shopledger-cp2-preview\architecture.png`. It is not committed as a repository artifact.
- CP1 explanation was displayed in the Codex conversation with `D:\shopledger` as the working directory. No authentic screenshot file was captured. To complete visual evidence manually, capture (1) the CP1 explanation with the project folder/path visible, (2) the complete `docs/ARCHITECTURE.md` diagram rendered with all nodes readable, (3) terminal output for `node --test` showing the baseline characterization run passing, (4) the recorded pre-fix regression failure output, and (5) final passing tests with PR #693 visible. Keep the failure capture as historical evidence; do not rerun against modified source expecting it to fail.
