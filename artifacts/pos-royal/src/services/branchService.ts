import type { Branch } from "../types";
import { createPosBranch, listPosBranches } from "@workspace/api-client-react";
import { generateId, getBranches, saveBranches } from "./localDB";

function toBranch(value: Branch): Branch {
  return {
    id: value.id,
    name: value.name,
    createdAt: Number(value.createdAt),
    updatedAt: Number(value.updatedAt),
  };
}

export function getLocalBranches(): Branch[] {
  return getBranches();
}

export async function fetchBranches(): Promise<Branch[]> {
  const remote = (await listPosBranches()).map(toBranch);
  const local = getBranches();
  const byId = new Map<string, Branch>();
  for (const branch of local) byId.set(branch.id, branch);
  for (const branch of remote) byId.set(branch.id, branch);
  const merged = [...byId.values()].sort((a, b) => a.createdAt - b.createdAt);
  saveBranches(merged);
  return merged;
}

export async function createBranch(name: string): Promise<Branch> {
  const now = Date.now();
  const localBranch: Branch = {
    id: generateId(),
    name: name.trim(),
    createdAt: now,
    updatedAt: now,
  };

  if (!navigator.onLine) {
    saveBranches([...getBranches(), localBranch]);
    return localBranch;
  }

  try {
    const remote = await createPosBranch({ name: localBranch.name });
    const branch = toBranch(remote);
    saveBranches([...getBranches().filter((item) => item.id !== branch.id), branch]);
    return branch;
  } catch {
    // Network can disappear between navigator.onLine and the request.
    saveBranches([...getBranches(), localBranch]);
    return localBranch;
  }
}

/** Creates any local-only branches on the server after connectivity returns. */
export async function syncBranchDirectory(): Promise<Branch[]> {
  const local = getBranches();
  let remote: Branch[] = [];
  try {
    remote = await fetchBranches();
  } catch {
    return local;
  }

  const remoteIds = new Set(remote.map((branch) => branch.id));
  const pending = local.filter((branch) => !remoteIds.has(branch.id));
  for (const branch of pending) {
    try {
      const created = toBranch(await createPosBranch({
        id: branch.id,
        name: branch.name,
        createdAt: branch.createdAt,
        updatedAt: branch.updatedAt,
      }));
      remote = [...remote.filter((item) => item.id !== created.id), created];
    } catch {
      // Keep the local branch; it will be retried on the next online event.
    }
  }
  const merged = [...new Map(remote.map((branch) => [branch.id, branch])).values()]
    .sort((a, b) => a.createdAt - b.createdAt);
  saveBranches(merged);
  return merged;
}