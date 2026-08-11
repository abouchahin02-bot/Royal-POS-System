import { pgTable, text, jsonb, bigint, index } from "drizzle-orm/pg-core";

/** Branch directory shared by the POS installation */
export const posBranchesTable = pgTable("pos_branches", {
  id: text("id").primaryKey(),
  organizationId: text("organization_id").notNull().default("legacy"),
  name: text("name").notNull(),
  createdAt: bigint("created_at", { mode: "number" }).notNull().default(0),
  updatedAt: bigint("updated_at", { mode: "number" }).notNull().default(0),
});

/** One state row per branch (categories + settings) */
export const posStoreTable = pgTable("pos_store", {
  id: text("id").primaryKey(),
  organizationId: text("organization_id").notNull().default("legacy"),
  categoriesData: jsonb("categories_data").notNull().default([]),
  categoriesUpdatedAt: bigint("categories_updated_at", { mode: "number" }).notNull().default(0),
  settingsData: jsonb("settings_data").notNull().default({}),
  settingsUpdatedAt: bigint("settings_updated_at", { mode: "number" }).notNull().default(0),
});

/** One row per receipt */
export const posReceiptsTable = pgTable("pos_receipts", {
  id: text("id").primaryKey(),
  organizationId: text("organization_id").notNull().default("legacy"),
  branchId: text("branch_id").notNull().default("default"),
  data: jsonb("data").notNull(),
  createdAt: bigint("created_at", { mode: "number" }).notNull().default(0),
}, (table) => ({
  branchCreatedAtIdx: index("pos_receipts_branch_created_at_idx").on(table.branchId, table.createdAt),
}));
