export function screenLeaseId(runId: string, fence: number): string {
  return `${runId}:${fence}`;
}

export function parseScreenLeaseId(leaseId: string): { ownerId: string; fence: number } {
  const separator = leaseId.lastIndexOf(":");
  if (separator <= 0) return { ownerId: leaseId, fence: 0 };
  const rawFence = leaseId.slice(separator + 1);
  if (!/^\d+$/.test(rawFence)) return { ownerId: leaseId, fence: 0 };
  const fence = Number(rawFence);
  if (!Number.isSafeInteger(fence)) return { ownerId: leaseId, fence: 0 };
  return { ownerId: leaseId.slice(0, separator), fence };
}

export function canTakeScreenLease(
  existing: string | undefined,
  incoming: string | undefined,
): boolean {
  if (!incoming) return false;
  if (!existing || existing === incoming) return true;
  return parseScreenLeaseId(incoming).fence > parseScreenLeaseId(existing).fence;
}

export function canReleaseScreenLease(
  existing: string | undefined,
  incoming: string | undefined,
): boolean {
  if (!incoming || !existing || existing === incoming) return true;
  const current = parseScreenLeaseId(existing);
  const next = parseScreenLeaseId(incoming);
  return next.ownerId === current.ownerId && next.fence >= current.fence;
}
