---
name: Branch data isolation
description: Durable rule for keeping POS products, inventory, receipts, settings, and carts separated by branch.
---

The selected branch ID is the boundary for all POS state. Local storage keys, server sync requests, server state rows, receipt records, settings, and the active cart must all be scoped to that branch.

**Why:** A shared key or shared sync endpoint can silently mix inventory and sales between locations, which is a data-integrity failure for a multi-branch POS.

**How to apply:** Require branch selection before mounting the main POS workspace. On branch changes, remount branch-scoped providers and load only that branch's local/server state. Preserve offline-created branches and register them when connectivity returns.