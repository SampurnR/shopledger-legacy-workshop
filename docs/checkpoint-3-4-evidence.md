# Checkpoints 3 and 4: invoice ticket

Ticket: invoice GST and totals disagree with checkout for ticket 1.

## CP3 — characterize the starter first

The untouched starter revision was `68c85a9e1cb97c470b4bfd9d1a3f99488cec8639` (`origin/main`). The characterization tests live at `checkpoint-evidence/cp3/invoice.characterization.cjs`. They use only in-memory order objects and are named `CURRENT BEHAVIOUR` to make clear that they pin the old, incorrect results. The `.cjs` suffix keeps these historical assertions out of the fixed branch's default test discovery.

Run them against the starter revision:

```sh
git worktree add --detach /tmp/shopledger-cp3 origin/main
mkdir -p /tmp/shopledger-cp3/checkpoint-evidence/cp3
cp checkpoint-evidence/cp3/invoice.characterization.cjs /tmp/shopledger-cp3/checkpoint-evidence/cp3/
cd /tmp/shopledger-cp3
node --test checkpoint-evidence/cp3/invoice.characterization.cjs
```

Result: 2 passed, 0 failed. The tests pin the starter's Order #1002-style output (₹183.60 GST and ₹1,083.24 invoice total against a ₹963.90 ledger total) and the uncapped, tax-inclusive SAVE10 discount (₹264.32 on Order #1004's ₹2,240 subtotal).

## CP4 — reproduce, fix and review

The four correct-behaviour tests in `test/invoice.test.js` were run against the starter revision before relying on the fix: 4 failed, exposing the GST, coupon cap, zero-rate and mixed-slab mismatches. On the fixed branch, `node --test` reports 4 passed, 0 failed.

The smallest repair delegates invoice calculations to the existing checkout pricing module in `lib/invoice.js`; invoice row fields and HTML rendering remain intact. This keeps the fix within the invoice module and its regression tests.

For runtime reproduction, the starter and fixed revisions were launched in separate temporary Git worktrees on ports 3301 and 3302. A GET to `/orders/1002/invoice` returned HTTP 200 in both. The starter rendered ₹1,083.24 and showed the reconciliation warning; the fixed revision rendered ₹963.90 with no warning. SHA-256 for `data/db.json` in both worktrees remained `5eb8a81a552ca87e4d0a1a5c78ae0312af93e45cb70f490470a761460c141b09` before and after the read-only checks.

Review: checkout pricing is the single source for GST slab selection, discount application and capped coupons. Regression tests cover HSN GST, the coupon cap, explicit decimal/zero GST, mixed slabs and rendered reconciliation. No dependency was added and no database contents were changed.
