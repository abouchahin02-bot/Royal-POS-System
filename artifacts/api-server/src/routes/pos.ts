import { Router, type IRouter } from "express";
import { db, posBranchesTable, posReceiptsTable, posStoreTable } from "@workspace/db";
import { asc, eq } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import net from "node:net";

const router: IRouter = Router();
const LEGACY_BRANCH_ID = "main";
const LEGACY_BRANCH_NAME = "الفرع الرئيسي";

type SyncPayload = {
  categories: unknown[];
  receipts: unknown[];
  settings: Record<string, unknown>;
  categoriesUpdatedAt: number;
  settingsUpdatedAt: number;
};

function validatePrinterHost(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const host = value.trim();
  if (!host || host.length > 253 || /[\s/\\"'`]/.test(host)) return null;
  return host;
}

function sendRawToPrinter(host: string, port: number, payload: Buffer): Promise<void> {
  return new Promise((resolve, reject) => {
    const socket = net.createConnection({ host, port });
    const timeout = setTimeout(() => {
      socket.destroy();
      reject(new Error("Printer connection timed out"));
    }, 6000);

    socket.once("connect", () => {
      socket.end(payload, () => {
        clearTimeout(timeout);
        resolve();
      });
    });
    socket.once("error", (error) => {
      clearTimeout(timeout);
      reject(error);
    });
    socket.once("close", () => clearTimeout(timeout));
  });
}

function queryBranchId(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const id = value.trim();
  return id.length > 0 && id.length <= 120 ? id : null;
}

async function ensureLegacyBranch() {
  const branches = await db.select().from(posBranchesTable).limit(1);
  if (branches.length > 0) return;

  const legacyStore = await db
    .select()
    .from(posStoreTable)
    .where(eq(posStoreTable.id, "default"));
  if (!legacyStore[0]) return;

  const now = Date.now();

  await db
    .insert(posBranchesTable)
    .values({
      id: LEGACY_BRANCH_ID,
      name: LEGACY_BRANCH_NAME,
      createdAt: now,
      updatedAt: now,
    })
    .onConflictDoNothing();

  await db
    .insert(posStoreTable)
    .values({
      id: LEGACY_BRANCH_ID,
      categoriesData: legacyStore[0].categoriesData,
      categoriesUpdatedAt: legacyStore[0].categoriesUpdatedAt,
      settingsData: legacyStore[0].settingsData,
      settingsUpdatedAt: legacyStore[0].settingsUpdatedAt,
    })
    .onConflictDoNothing();

  await db
    .update(posReceiptsTable)
    .set({ branchId: LEGACY_BRANCH_ID })
    .where(eq(posReceiptsTable.branchId, "default"));
}

async function ensureBranchState(branchId: string) {
  const [branch] = await db
    .select()
    .from(posBranchesTable)
    .where(eq(posBranchesTable.id, branchId));
  if (!branch) return null;

  await db
    .insert(posStoreTable)
    .values({ id: branchId })
    .onConflictDoNothing();
  return branch;
}

router.get("/pos/branches", async (_req, res): Promise<void> => {
  await ensureLegacyBranch();
  const branches = await db
    .select()
    .from(posBranchesTable)
    .orderBy(asc(posBranchesTable.createdAt));
  res.json(branches);
});

router.post("/pos/branches", async (req, res): Promise<void> => {
  const name = typeof req.body?.name === "string" ? req.body.name.trim() : "";
  if (name.length < 2 || name.length > 80) {
    res.status(400).json({ error: "Branch name must be between 2 and 80 characters" });
    return;
  }

  const now = Date.now();
  const branch = {
    id: typeof req.body?.id === "string" && req.body.id.trim()
      ? req.body.id.trim()
      : randomUUID(),
    name,
    createdAt: now,
    updatedAt: now,
  };
  const [created] = await db
    .insert(posBranchesTable)
    .values(branch)
    .returning();

  await db.insert(posStoreTable).values({ id: created.id });
  res.status(201).json(created);
});

router.get("/pos/sync", async (req, res): Promise<void> => {
  const branchId = queryBranchId(req.query.branchId);
  if (!branchId) {
    res.status(400).json({ error: "branchId is required" });
    return;
  }
  const branch = await ensureBranchState(branchId);
  if (!branch) {
    res.status(404).json({ error: "Branch not found" });
    return;
  }

  const [storeRow] = await db
    .select()
    .from(posStoreTable)
    .where(eq(posStoreTable.id, branchId));
  const receipts = await db
    .select()
    .from(posReceiptsTable)
    .where(eq(posReceiptsTable.branchId, branchId))
    .orderBy(asc(posReceiptsTable.createdAt));

  res.json({
    categories: storeRow?.categoriesData ?? [],
    settings: storeRow?.settingsData ?? {},
    receipts: receipts.map((r) => r.data),
    categoriesUpdatedAt: storeRow?.categoriesUpdatedAt ?? 0,
    settingsUpdatedAt: storeRow?.settingsUpdatedAt ?? 0,
  });
});

router.put("/pos/sync", async (req, res): Promise<void> => {
  const branchId = queryBranchId(req.query.branchId);
  if (!branchId) {
    res.status(400).json({ error: "branchId is required" });
    return;
  }
  const branch = await ensureBranchState(branchId);
  if (!branch) {
    res.status(404).json({ error: "Branch not found" });
    return;
  }

  const body = req.body as Partial<SyncPayload>;
  if (
    !Array.isArray(body.categories) ||
    !Array.isArray(body.receipts) ||
    !body.settings ||
    typeof body.settings !== "object" ||
    typeof body.categoriesUpdatedAt !== "number" ||
    typeof body.settingsUpdatedAt !== "number"
  ) {
    res.status(400).json({ error: "Invalid sync payload" });
    return;
  }

  const [existing] = await db
    .select()
    .from(posStoreTable)
    .where(eq(posStoreTable.id, branchId));
  const serverCatsTs = existing?.categoriesUpdatedAt ?? 0;
  const serverSetTs = existing?.settingsUpdatedAt ?? 0;
  const categoriesData = body.categoriesUpdatedAt >= serverCatsTs
    ? body.categories
    : (existing?.categoriesData ?? []);
  const categoriesUpdatedAt = Math.max(body.categoriesUpdatedAt, serverCatsTs);
  const settingsData = body.settingsUpdatedAt >= serverSetTs
    ? body.settings
    : (existing?.settingsData ?? {});
  const settingsUpdatedAt = Math.max(body.settingsUpdatedAt, serverSetTs);

  const [storeRow] = await db
    .insert(posStoreTable)
    .values({
      id: branchId,
      categoriesData,
      categoriesUpdatedAt,
      settingsData,
      settingsUpdatedAt,
    })
    .onConflictDoUpdate({
      target: posStoreTable.id,
      set: { categoriesData, categoriesUpdatedAt, settingsData, settingsUpdatedAt },
    })
    .returning();

  for (const value of body.receipts) {
    const receipt = value as { id?: unknown; createdAt?: unknown };
    if (typeof receipt.id !== "string") continue;
    await db
      .insert(posReceiptsTable)
      .values({
        id: `${branchId}:${receipt.id}`,
        branchId,
        data: value,
        createdAt: typeof receipt.createdAt === "number" ? receipt.createdAt : Date.now(),
      })
      .onConflictDoUpdate({
        target: posReceiptsTable.id,
        set: { data: value },
      });
  }

  const receipts = await db
    .select()
    .from(posReceiptsTable)
    .where(eq(posReceiptsTable.branchId, branchId))
    .orderBy(asc(posReceiptsTable.createdAt));

  res.json({
    categories: storeRow.categoriesData ?? [],
    settings: storeRow.settingsData ?? {},
    receipts: receipts.map((r) => r.data),
    categoriesUpdatedAt: storeRow.categoriesUpdatedAt,
    settingsUpdatedAt: storeRow.settingsUpdatedAt,
  });
});

router.post("/pos/print/network", async (req, res): Promise<void> => {
  const host = validatePrinterHost(req.body?.host);
  const port = Number(req.body?.port ?? 9100);
  const dataBase64 = typeof req.body?.dataBase64 === "string" ? req.body.dataBase64 : "";

  if (!host || !Number.isInteger(port) || port < 1 || port > 65535) {
    res.status(400).json({ error: "عنوان الطابعة والمنفذ غير صالحين" });
    return;
  }
  if (!dataBase64 || dataBase64.length > 2_000_000) {
    res.status(400).json({ error: "بيانات الطباعة غير صالحة" });
    return;
  }

  try {
    await sendRawToPrinter(host, port, Buffer.from(dataBase64, "base64"));
    res.json({ ok: true });
  } catch (error) {
    req.log.warn({ host, port, error }, "Network printer send failed");
    res.status(502).json({ error: "تعذر الاتصال بالطابعة الشبكية" });
  }
});

export default router;