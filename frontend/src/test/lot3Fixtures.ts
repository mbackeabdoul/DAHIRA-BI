import type { CashEntryDto, MemberItem } from '../api/types';
import type { FinanceActiveMemberDto } from '../features/cash/financeMembersApi';
import type { CollectionDetailDto, CollectionSummaryDto } from '../features/collections/collectionsApi';
import type {
  DiayanteCampaignManagerDto,
  DiayanteDonationDto,
  ListDiayanteDonationsResponse,
} from '../features/diayante/diayanteApi';

export const financeActiveMembersFixture: FinanceActiveMemberDto[] = [
  { id: 'm-1', fullName: 'Aminata Ndiaye', memberNumber: 'DH-001' },
  { id: 'm-2', fullName: 'Moussa Diop', memberNumber: 'DH-002' },
];

export const activeMembersFixture: MemberItem[] = [
  {
    id: 'm-1',
    fullName: 'Aminata Ndiaye',
    phone: '771111111',
    memberNumber: 'DH-001',
    joinedAt: '2026-01-01T00:00:00.000Z',
    status: 'active',
    accountType: 'member',
    roles: [],
  },
  {
    id: 'm-2',
    fullName: 'Moussa Diop',
    phone: '772222222',
    memberNumber: 'DH-002',
    joinedAt: '2026-01-02T00:00:00.000Z',
    status: 'active',
    accountType: 'member',
    roles: [],
  },
];

export const openCollectionFixture: CollectionSummaryDto = {
  id: 'col-1',
  name: 'Collecte Magal 2026',
  description: 'Frais de déplacement Magal',
  targetAmount: null,
  amountPerMember: 5000,
  effectiveTargetAmount: 10000,
  dueDate: '2026-08-15T00:00:00.000Z',
  isMandatory: true,
  scope: 'all_active',
  status: 'open',
  totalCollected: 7000,
  remainingAmount: 3000,
  progressPercent: 70,
  paidParticipantsCount: 1,
  activeParticipantsCount: 2,
  closedAt: null,
  createdAt: '2026-05-01T10:00:00.000Z',
};

export const closedCollectionFixture: CollectionSummaryDto = {
  ...openCollectionFixture,
  id: 'col-2',
  name: 'Collecte Gamou 2025',
  status: 'closed',
  totalCollected: 10000,
  remainingAmount: 0,
  progressPercent: 100,
  paidParticipantsCount: 2,
  closedAt: '2025-10-01T18:00:00.000Z',
};

export const openCollectionDetailFixture: CollectionDetailDto = {
  collection: openCollectionFixture,
  summary: {
    activeParticipantsCount: 2,
    disabledParticipantsCount: 1,
    paidCount: 1,
    partialCount: 1,
    unpaidActiveCount: 0,
  },
  participants: [
    {
      memberId: 'm-1',
      fullName: 'Aminata Ndiaye',
      memberNumber: 'DH-001',
      memberStatus: 'active',
      expectedAmount: 5000,
      paidAmount: 5000,
      remainingAmount: 0,
      status: 'paid',
    },
    {
      memberId: 'm-2',
      fullName: 'Moussa Diop',
      memberNumber: 'DH-002',
      memberStatus: 'active',
      expectedAmount: 5000,
      paidAmount: 2000,
      remainingAmount: 3000,
      status: 'partial',
    },
    {
      memberId: 'm-3',
      fullName: 'Ibrahima Fall',
      memberNumber: 'DH-003',
      memberStatus: 'disabled',
      expectedAmount: 5000,
      paidAmount: 0,
      remainingAmount: 5000,
      status: 'unpaid',
    },
  ],
  payments: [
    {
      id: 'cp-1',
      memberId: 'm-1',
      memberFullName: 'Aminata Ndiaye',
      memberNumber: 'DH-001',
      cashEntryId: 'ce-1',
      amount: 5000,
      receiptReference: 'REC-COL-001',
      paidAt: '2026-05-05T10:00:00.000Z',
      status: 'active',
      cancelledAt: null,
      cancellationReason: null,
    },
  ],
};

export const openCampaignFixture: DiayanteCampaignManagerDto = {
  id: 'camp-1',
  name: 'Ziar Touba 2026',
  description: 'Contribution libre pour le Ziar',
  targetAmount: 100000,
  status: 'open',
  closedAt: null,
  createdAt: '2026-05-01T10:00:00.000Z',
  confirmedTotal: 15000,
  confirmedCount: 1,
  pendingTotal: 10000,
  pendingCount: 1,
};

export const pendingDonationFixture: DiayanteDonationDto = {
  id: 'don-1',
  memberId: 'm-1',
  memberFullName: 'Aminata Ndiaye',
  memberNumber: 'DH-001',
  memberStatus: 'active',
  campaignId: 'camp-1',
  campaignName: 'Ziar Touba 2026',
  causeLabel: 'Ziar Touba 2026',
  amount: 10000,
  status: 'pending',
  cashEntryId: null,
  receiptReference: null,
  declaredAt: '2026-05-10T10:00:00.000Z',
  confirmedAt: null,
  cancelledAt: null,
  cancellationReason: null,
};

export const confirmedDonationFixture: DiayanteDonationDto = {
  ...pendingDonationFixture,
  id: 'don-2',
  memberId: 'm-2',
  memberFullName: 'Moussa Diop',
  memberNumber: 'DH-002',
  amount: 15000,
  status: 'confirmed',
  cashEntryId: 'ce-dia-1',
  receiptReference: 'REC-DIA-001',
  confirmedAt: '2026-05-11T10:00:00.000Z',
};

export const cancelledDonationFixture: DiayanteDonationDto = {
  ...confirmedDonationFixture,
  id: 'don-3',
  causeLabel: 'Entraide',
  campaignId: null,
  campaignName: null,
  amount: 5000,
  status: 'cancelled',
  receiptReference: 'REC-DIA-002',
  cancelledAt: '2026-05-12T10:00:00.000Z',
  cancellationReason: 'Erreur de saisie',
};

export const donationsResponseFixture: ListDiayanteDonationsResponse = {
  summary: {
    confirmedTotal: 15000,
    confirmedCount: 1,
    pendingTotal: 10000,
    pendingCount: 1,
    cancelledCount: 1,
  },
  donations: [pendingDonationFixture, confirmedDonationFixture, cancelledDonationFixture],
};

export function makeCashEntryFixture(overrides: Partial<CashEntryDto> = {}): CashEntryDto {
  return {
    id: 'ce-lot3-1',
    direction: 'in',
    entryType: 'collection',
    category: null,
    amount: 5000,
    label: 'Collecte Magal — Aminata',
    receiptReference: 'REC-LOT3-01',
    occurredAt: '2026-05-10T10:00:00.000Z',
    createdBy: { accountId: 'acc-1', fullName: 'Trésorier' },
    isCancelled: false,
    reversalOfEntryId: null,
    reversedByEntryId: null,
    cancellationReason: null,
    sassPaymentId: null,
    collectionPaymentId: null,
    diayanteDonationId: null,
    createdAt: '2026-05-10T10:00:00.000Z',
    ...overrides,
  };
}
