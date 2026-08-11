import { index, jsonb, pgEnum, pgTable, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";

export const organizationPlanStatusEnum = pgEnum("organization_plan_status", [
  "active",
  "trial",
  "expired",
]);

export const organizationRoleEnum = pgEnum("organization_role", [
  "OWNER",
  "MANAGER",
  "CASHIER",
]);

export const organizationsTable = pgTable("organizations", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  ownerId: text("owner_id").notNull(),
  planStatus: organizationPlanStatusEnum("plan_status").notNull().default("trial"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const organizationMembersTable = pgTable(
  "organization_members",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id").notNull(),
    userId: text("user_id").notNull(),
    role: organizationRoleEnum("role").notNull().default("CASHIER"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("organization_members_org_user_idx").on(table.organizationId, table.userId),
    index("organization_members_user_idx").on(table.userId),
  ],
);

export const productsTable = pgTable(
  "products",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id").notNull().default("legacy"),
    branchId: text("branch_id").notNull(),
    data: jsonb("data").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("products_org_branch_idx").on(table.organizationId, table.branchId)],
);

export const salesTable = pgTable(
  "sales",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id").notNull().default("legacy"),
    branchId: text("branch_id").notNull(),
    data: jsonb("data").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("sales_org_branch_created_idx").on(table.organizationId, table.branchId, table.createdAt)],
);

export const inventoryTable = pgTable(
  "inventory",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id").notNull().default("legacy"),
    branchId: text("branch_id").notNull(),
    productId: text("product_id").notNull(),
    data: jsonb("data").notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("inventory_org_branch_product_idx").on(table.organizationId, table.branchId, table.productId)],
);

export const customersTable = pgTable(
  "customers",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id").notNull().default("legacy"),
    branchId: text("branch_id"),
    name: text("name").notNull(),
    phone: text("phone"),
    data: jsonb("data").notNull().default({}),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("customers_org_branch_idx").on(table.organizationId, table.branchId)],
);