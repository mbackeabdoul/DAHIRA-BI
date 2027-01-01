import type { PrismaClient } from '@prisma/client';
import type { DahiraExportRawData } from './settings.repository.js';

export async function loadDahiraExportData(
  prisma: PrismaClient,
  dahiraId: string,
): Promise<DahiraExportRawData | null> {
  const dahira = await prisma.dahira.findUnique({
    where: { id: dahiraId },
    select: {
      id: true,
      name: true,
      city: true,
      address: true,
      description: true,
      status: true,
      logoUpdatedAt: true,
      createdAt: true,
    },
  });
  if (!dahira) return null;

  const [
    members,
    roles,
    sassConfig,
    sassRates,
    sassPayments,
    sassExemptions,
    collections,
    diayanteCampaigns,
    diayanteDonations,
    cashEntries,
    events,
    activityLogs,
  ] = await Promise.all([
    prisma.member.findMany({
      where: { dahiraId },
      orderBy: { createdAt: 'asc' },
      select: {
        id: true,
        memberNumber: true,
        joinedAt: true,
        status: true,
        photoUpdatedAt: true,
        createdAt: true,
        account: {
          select: { id: true, fullName: true, phone: true, accountType: true, isActive: true },
        },
        roleAssignments: {
          select: { roleId: true, role: { select: { name: true } } },
        },
      },
    }),
    prisma.role.findMany({
      where: { dahiraId },
      orderBy: { createdAt: 'asc' },
      select: {
        id: true,
        code: true,
        name: true,
        isSystem: true,
        createdAt: true,
        permissions: { select: { permissionId: true } },
      },
    }),
    prisma.sassConfig.findUnique({
      where: { dahiraId },
      select: {
        id: true,
        monthlyAmount: true,
        dueDay: true,
        lateThresholdMonths: true,
        firstConfiguredMonth: true,
        createdAt: true,
        updatedAt: true,
      },
    }),
    prisma.sassMonthlyRate.findMany({
      where: { dahiraId },
      orderBy: { effectiveFromMonth: 'asc' },
      select: {
        id: true,
        effectiveFromMonth: true,
        monthlyAmount: true,
        createdByAccountId: true,
        createdAt: true,
      },
    }),
    prisma.sassPayment.findMany({
      where: { dahiraId },
      orderBy: { paidAt: 'asc' },
      select: {
        id: true, memberId: true, cashEntryId: true, amount: true, receiptReference: true,
        paidAt: true, status: true, cancelledAt: true, cancelledByAccountId: true,
        cancellationReason: true, createdByAccountId: true, createdAt: true,
        allocations: { select: { id: true, month: true, expectedAmount: true, allocatedAmount: true } },
      },
    }),
    prisma.sassExemption.findMany({
      where: { dahiraId },
      orderBy: { month: 'asc' },
      select: { id: true, memberId: true, month: true, reason: true, createdByAccountId: true, createdAt: true },
    }),
    prisma.collection.findMany({
      where: { dahiraId },
      orderBy: { createdAt: 'asc' },
      select: {
        id: true, eventId: true, name: true, description: true, targetAmount: true,
        amountPerMember: true, dueDate: true, isMandatory: true, scope: true, status: true,
        closedAt: true, closedByAccountId: true, createdByAccountId: true, createdAt: true,
        participants: { select: { memberId: true, createdAt: true } },
        payments: {
          select: {
            id: true, memberId: true, cashEntryId: true, amount: true, receiptReference: true,
            paidAt: true, status: true, cancelledAt: true, cancelledByAccountId: true,
            cancellationReason: true, createdByAccountId: true, createdAt: true,
          },
        },
      },
    }),
    prisma.diayanteCampaign.findMany({
      where: { dahiraId },
      orderBy: { createdAt: 'asc' },
      select: {
        id: true, name: true, description: true, targetAmount: true, status: true,
        closedAt: true, closedByAccountId: true, createdByAccountId: true, createdAt: true,
      },
    }),
    prisma.diayanteDonation.findMany({
      where: { dahiraId },
      orderBy: { declaredAt: 'asc' },
      select: {
        id: true, campaignId: true, causeLabel: true, memberId: true, amount: true,
        status: true, cashEntryId: true, receiptReference: true, declaredAt: true,
        confirmedAt: true, confirmedByAccountId: true, cancelledAt: true,
        cancelledByAccountId: true, cancellationReason: true, createdByAccountId: true, createdAt: true,
      },
    }),
    prisma.cashEntry.findMany({
      where: { dahiraId },
      orderBy: { occurredAt: 'asc' },
      select: {
        id: true, direction: true, entryType: true, category: true, amount: true,
        label: true, receiptReference: true, occurredAt: true, createdByAccountId: true,
        reversalOfEntryId: true, cancellationReason: true, createdAt: true,
      },
    }),
    prisma.event.findMany({
      where: { dahiraId },
      orderBy: { startsAt: 'asc' },
      select: {
        id: true, title: true, type: true, startsAt: true, endsAt: true, location: true,
        description: true, status: true, cancelledAt: true, cancelledByAccountId: true,
        cancellationReason: true, createdByAccountId: true, createdAt: true, updatedAt: true,
        participants: {
          select: {
            id: true, memberId: true, rsvpStatus: true, rsvpUpdatedAt: true,
            attendanceStatus: true, attendanceMarkedAt: true, attendanceMarkedByAccountId: true,
          },
        },
      },
    }),
    prisma.activityLog.findMany({
      where: { dahiraId },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true, actorAccountId: true, category: true, action: true, summary: true,
        targetType: true, targetId: true, metadata: true, createdAt: true,
      },
    }),
  ]);

  return {
    dahira: {
      id: dahira.id,
      name: dahira.name,
      city: dahira.city,
      address: dahira.address,
      description: dahira.description,
      status: dahira.status,
      hasLogo: dahira.logoUpdatedAt !== null,
      logoUpdatedAt: dahira.logoUpdatedAt ? dahira.logoUpdatedAt.toISOString() : null,
      createdAt: dahira.createdAt.toISOString(),
    },
    members: members.map((m) => ({
      id: m.id,
      accountId: m.account.id,
      fullName: m.account.fullName,
      phone: m.account.phone,
      accountType: m.account.accountType,
      isActive: m.account.isActive,
      memberNumber: m.memberNumber,
      joinedAt: m.joinedAt.toISOString(),
      status: m.status,
      hasPhoto: m.photoUpdatedAt !== null,
      photoUpdatedAt: m.photoUpdatedAt ? m.photoUpdatedAt.toISOString() : null,
      roles: m.roleAssignments.map((ra) => ({ id: ra.roleId, name: ra.role.name })),
    })),
    roles: roles.map((r) => ({
      id: r.id,
      code: r.code,
      name: r.name,
      isSystem: r.isSystem,
      permissionIds: r.permissions.map((p) => p.permissionId),
      createdAt: r.createdAt.toISOString(),
    })),
    sass: {
      config: sassConfig,
      monthlyRates: sassRates,
      payments: sassPayments,
      exemptions: sassExemptions,
    },
    collections,
    diayante: {
      campaigns: diayanteCampaigns,
      donations: diayanteDonations,
    },
    cashEntries,
    events,
    activityLogs,
  };
}
