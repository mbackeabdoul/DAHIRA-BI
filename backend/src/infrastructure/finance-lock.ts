import type { Prisma, PrismaClient } from '@prisma/client';
import { computeCashBalance, type CashEntryDirection } from '../domain/cash.js';

/**
 * Serializes all financial mutations for a given dahira inside the active
 * PostgreSQL transaction using a transaction-scoped advisory lock.
 * Shared across Cash, Sass, Collections, and Diayante (zero deadlock risk).
 */
export async function acquireFinanceLock(
  tx: Prisma.TransactionClient,
  dahiraId: string,
): Promise<void> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('finance'), hashtext(${dahiraId}))`;
}

export async function computeDahiraBalanceTx(
  tx: Prisma.TransactionClient | PrismaClient,
  dahiraId: string,
): Promise<number> {
  const rows = await tx.cashEntry.findMany({
    where: { dahiraId },
    select: { direction: true, amount: true },
  });
  return computeCashBalance(
    rows.map((r) => ({ direction: r.direction as CashEntryDirection, amount: r.amount })),
  );
}
