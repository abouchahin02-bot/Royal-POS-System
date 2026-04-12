# Workspace

## Overview

pnpm workspace monorepo using TypeScript. Each package manages its own dependencies.

## Stack

- **Monorepo tool**: pnpm workspaces
- **Node.js version**: 24
- **Package manager**: pnpm
- **TypeScript version**: 5.9
- **API framework**: Express 5
- **Database**: PostgreSQL + Drizzle ORM
- **Validation**: Zod (`zod/v4`), `drizzle-zod`
- **API codegen**: Orval (from OpenAPI spec)
- **Build**: esbuild (CJS bundle)

## Artifacts

### Royal POS (`artifacts/pos-royal`)
- **Type**: React + Vite web app (frontend-only POS)
- **Theme**: Royal Gold (#d4af37) on Deep Black (#000000) with glassmorphism cards
- **Direction**: RTL Arabic
- **Storage**: localStorage (no backend needed)
- **Features**:
  - Sales page with barcode scanning, product grid, inline cart editing
  - Smart Scanner: unknown barcodes trigger Quick Add Modal → saves to uncategorized
  - Products page with full CRUD (Cost, Price, Stock, Alert, Variants)
  - Receipts page with expandable strips and inline qty/price editing
  - Reports/analytics dashboard
  - Settings drawer (hidden behind golden arrow) with font selection (Cairo/Tajawal) and size slider
  - Data export/import (JSON backup)
- **Fonts**: Cairo, Tajawal (selectable), Inter (numeric)

## Key Commands

- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)
- `pnpm --filter @workspace/api-server run dev` — run API server locally

See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details.
