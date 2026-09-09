---
name: Development schema sync
description: The development database must be synchronized after Drizzle schema changes before exercising API routes that query new tables or columns.
---

Run the database schema push after reviewing Drizzle changes and before validating API-backed workflows in development.

**Why:** The API can compile and the frontend can render while requests fail with HTTP 500 when the development database has not received newly added tables or columns.

**How to apply:** Treat a successful typecheck as insufficient for schema-backed changes; verify the development schema and exercise the affected API endpoints after applying it.