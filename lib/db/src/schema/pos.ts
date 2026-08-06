import { pgTable, text, jsonb, bigint } from "drizzle-orm/pg-core";

/** Single-row store state (categories + settings) */
export const posStoreTable = pgTable("pos_store", {
  id: text("id").primaryKey().default("default"),
  categoriesData: jsonb("categories_data").notNull().default([]),
  categoriesUpdatedAt: bigint("categories_updated_at", { mode: "number" }).notNull().default(0),
  settingsData: jsonb("settings_data").notNull().default({}),
  settingsUpdatedAt: bigint("settings_updated_at", { mode: "number" }).notNull().default(0),
});

/** One row per receipt */
export const posReceiptsTable = pgTable("pos_receipts", {
  id: text("id").primaryKey(),
  data: jsonb("data").notNull(),
  createdAt: bigint("created_at", { mode: "number" }).notNull().default(0),
});
