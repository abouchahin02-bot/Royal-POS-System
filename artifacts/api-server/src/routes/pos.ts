import { Router, type IRouter } from "express";
import { db } from "@workspace/db";
import { posStoreTable, posReceiptsTable } from "@workspace/db";
import { eq } from "drizzle-orm";

const router: IRouter = Router();

/** GET /pos/sync — pull full POS state */
router.get("/pos/sync", async (req, res): Promise<void> => {
  // Ensure store row exists
  const [store] = await db
    .insert(posStoreTable)
    .values({ id: "default" })
    .onConflictDoNothing()
    .returning();

  const storeRow = store ??
    (await db.select().from(posStoreTable).where(eq(posStoreTable.id, "default")))[0];

  if (!storeRow) {
    res.status(500).json({ error: "Store row missing" });
    return;
  }

  const receipts = await db
    .select()
    .from(posReceiptsTable)
    .orderBy(posReceiptsTable.createdAt);

  res.json({
    categories: storeRow.categoriesData ?? [],
    settings: storeRow.settingsData ?? {},
    receipts: receipts.map((r) => r.data),
    categoriesUpdatedAt: storeRow.categoriesUpdatedAt,
    settingsUpdatedAt: storeRow.settingsUpdatedAt,
  });
});

/** PUT /pos/sync — push POS state, last-write-wins per section */
router.put("/pos/sync", async (req, res): Promise<void> => {
  const body = req.body as {
    categories: unknown[];
    receipts: unknown[];
    settings: Record<string, unknown>;
    categoriesUpdatedAt: number;
    settingsUpdatedAt: number;
  };

  if (
    !Array.isArray(body.categories) ||
    !Array.isArray(body.receipts) ||
    typeof body.settings !== "object" ||
    typeof body.categoriesUpdatedAt !== "number" ||
    typeof body.settingsUpdatedAt !== "number"
  ) {
    res.status(400).json({ error: "Invalid sync payload" });
    return;
  }

  // Fetch current server state
  const [existing] = await db
    .select()
    .from(posStoreTable)
    .where(eq(posStoreTable.id, "default"));

  const serverCatsTs = existing?.categoriesUpdatedAt ?? 0;
  const serverSetTs = existing?.settingsUpdatedAt ?? 0;

  const newCatsData = body.categoriesUpdatedAt >= serverCatsTs
    ? body.categories
    : (existing?.categoriesData ?? []);
  const newCatsTs = Math.max(body.categoriesUpdatedAt, serverCatsTs);

  const newSetData = body.settingsUpdatedAt >= serverSetTs
    ? body.settings
    : (existing?.settingsData ?? {});
  const newSetTs = Math.max(body.settingsUpdatedAt, serverSetTs);

  // Upsert store row
  const [storeRow] = await db
    .insert(posStoreTable)
    .values({
      id: "default",
      categoriesData: newCatsData,
      categoriesUpdatedAt: newCatsTs,
      settingsData: newSetData,
      settingsUpdatedAt: newSetTs,
    })
    .onConflictDoUpdate({
      target: posStoreTable.id,
      set: {
        categoriesData: newCatsData,
        categoriesUpdatedAt: newCatsTs,
        settingsData: newSetData,
        settingsUpdatedAt: newSetTs,
      },
    })
    .returning();

  // Upsert receipts (client receipts always upserted; pull any server-only ones)
  if (body.receipts.length > 0) {
    for (const r of body.receipts) {
      const rec = r as { id: string; createdAt: number };
      if (typeof rec.id === "string") {
        await db
          .insert(posReceiptsTable)
          .values({ id: rec.id, data: r, createdAt: rec.createdAt ?? Date.now() })
          .onConflictDoUpdate({
            target: posReceiptsTable.id,
            set: { data: r },
          });
      }
    }
  }

  const allReceipts = await db
    .select()
    .from(posReceiptsTable)
    .orderBy(posReceiptsTable.createdAt);

  res.json({
    categories: storeRow.categoriesData ?? [],
    settings: storeRow.settingsData ?? {},
    receipts: allReceipts.map((r) => r.data),
    categoriesUpdatedAt: storeRow.categoriesUpdatedAt,
    settingsUpdatedAt: storeRow.settingsUpdatedAt,
  });
});

export default router;
