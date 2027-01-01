import { afterEach, describe, expect, it, vi } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ApiError } from '../api/httpClient';
import { membersApi } from '../api/members.api';
import type { MemberItem } from '../api/types';
import {
  collectionsApi,
  type MemberCollectionItemDto,
} from '../features/collections/collectionsApi';
import {
  diayanteApi,
  type MemberDiayanteResponse,
} from '../features/diayante/diayanteApi';
import { MemberCardModal } from '../features/members/components/MemberCardModal';
import { MemberCardVisual } from '../features/members/components/MemberCardVisual';
import { QrCodeSvg } from '../features/members/components/QrCodeSvg';
import { memberCardApi, type MemberCardDto } from '../features/members/memberCardApi';
import { MembersPage } from '../features/members/pages/MembersPage';
import { MySpacePage } from '../features/members/pages/MySpacePage';
import { openCampaignFixture } from './lot3Fixtures';

function renderWithQuery(ui: React.ReactElement) {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>{ui}</MemoryRouter>
    </QueryClientProvider>,
  );
}

const sampleCard: MemberCardDto = {
  dahiraName: 'Dahira Al-Azhar',
  dahiraCity: 'Thiès',
  fullName: 'Aminata Ndiaye',
  memberNumber: 'DH-007',
  joinedAt: '2026-01-15',
  status: 'active',
  qrPayload: JSON.stringify({
    v: 1,
    dahira: 'Dahira Al-Azhar',
    memberNumber: 'DH-007',
    fullName: 'Aminata Ndiaye',
    joinedAt: '2026-01-15',
  }),
};

const myCollectionsFixture: MemberCollectionItemDto[] = [
  {
    id: 'col-1',
    name: 'Collecte Magal 2026',
    description: 'Frais de déplacement',
    dueDate: '2026-08-15T00:00:00.000Z',
    isMandatory: true,
    status: 'open',
    amountPerMember: 5000,
    myPaidAmount: 3000,
    myRemainingAmount: 2000,
    myStatus: 'partial',
    payments: [
      {
        id: 'cp-1',
        amount: 3000,
        receiptReference: 'REC-COL-007',
        paidAt: '2026-05-10T10:00:00.000Z',
        status: 'active',
        cancelledAt: null,
        cancellationReason: null,
      },
    ],
  },
];

const myDiayanteFixture: MemberDiayanteResponse = {
  summary: {
    confirmedTotal: 15000,
    confirmedCount: 1,
    pendingTotal: 10000,
    pendingCount: 1,
  },
  donations: [
    {
      id: 'don-p1',
      campaignId: 'camp-1',
      campaignName: 'Ziar Touba 2026',
      causeLabel: 'Ziar Touba 2026',
      amount: 10000,
      status: 'pending',
      receiptReference: null,
      declaredAt: '2026-06-02T10:00:00.000Z',
      confirmedAt: null,
      cancelledAt: null,
      cancellationReason: null,
    },
    {
      id: 'don-c1',
      campaignId: null,
      campaignName: null,
      causeLabel: 'Entraide dahira',
      amount: 15000,
      status: 'confirmed',
      receiptReference: 'REC-DIA-009',
      declaredAt: '2026-05-12T10:00:00.000Z',
      confirmedAt: '2026-05-13T10:00:00.000Z',
      cancelledAt: null,
      cancellationReason: null,
    },
  ],
};

afterEach(() => {
  vi.restoreAllMocks();
});

describe('Frontend TDD — Lot 3 C2 : Carte membre QR SVG local & /my-space enrichi', () => {
  it('Q6: QrCodeSvg renders a pure local React <svg> with <rect> modules and zero external network calls', () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');

    const { container } = render(
      <QrCodeSvg payload={sampleCard.qrPayload} size={140} label="QR carte DH-007" />,
    );

    const svg = container.querySelector('svg');
    expect(svg).toBeInTheDocument();
    expect(svg).toHaveAttribute('role', 'img');
    expect(svg).toHaveAttribute('aria-label', 'QR carte DH-007');
    const rects = svg!.querySelectorAll('rect');
    expect(rects.length).toBeGreaterThan(20);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('L3-12 & Q6: MemberCardVisual displays official public info with QR code and zero phone or FCFA amount', () => {
    const { container } = render(<MemberCardVisual card={sampleCard} />);

    expect(screen.getByText('Dahira Al-Azhar')).toBeInTheDocument();
    expect(screen.getByText('Thiès')).toBeInTheDocument();
    expect(screen.getByText('Aminata Ndiaye')).toBeInTheDocument();
    expect(screen.getByText('DH-007')).toBeInTheDocument();
    expect(screen.getByText(/15\/01\/2026/)).toBeInTheDocument();
    expect(container.querySelector('svg')).toBeInTheDocument();

    // Zero sensitive/financial data on the card
    expect(container.textContent).not.toMatch(/771111111/);
    expect(container.textContent).not.toMatch(/FCFA/i);
  });

  it('L3-12 & Q6: MemberCardModal displays card with print button and handles MEMBER_DISABLED error', async () => {
    const printSpy = vi.spyOn(window, 'print').mockImplementation(() => {});
    vi.spyOn(memberCardApi, 'fetchMemberCard').mockResolvedValueOnce(sampleCard);

    const { unmount } = renderWithQuery(
      <MemberCardModal memberId="m-1" memberName="Aminata Ndiaye" onClose={vi.fn()} />,
    );

    const dialog = screen.getByRole('dialog');
    await waitFor(() => {
      expect(within(dialog).getByText('Dahira Al-Azhar')).toBeInTheDocument();
    });
    expect(within(dialog).getByText('DH-007')).toBeInTheDocument();

    await userEvent.click(within(dialog).getByRole('button', { name: /Imprimer la carte/i }));
    expect(printSpy).toHaveBeenCalledTimes(1);
    unmount();

    // Invalid case: disabled member returns 400 MEMBER_DISABLED
    vi.spyOn(memberCardApi, 'fetchMemberCard').mockRejectedValueOnce(
      new ApiError(
        400,
        'MEMBER_DISABLED',
        'La carte de membre est bloquée pour un compte désactivé.',
      ),
    );

    renderWithQuery(
      <MemberCardModal memberId="m-disabled" memberName="Ibrahima Fall" onClose={vi.fn()} />,
    );

    await waitFor(() => {
      expect(
        screen.getByText(/La carte de membre est bloquée pour un compte désactivé/i),
      ).toBeInTheDocument();
    });
    expect(screen.queryByRole('img', { name: /QR/i })).not.toBeInTheDocument();
  });

  it('L3-12: MembersPage shows Carte button only for active members and opens MemberCardModal on demand', async () => {
    const members: MemberItem[] = [
      {
        id: 'm-active',
        fullName: 'Aminata Ndiaye',
        phone: '771111111',
        memberNumber: 'DH-007',
        joinedAt: '2026-01-15T00:00:00.000Z',
        status: 'active',
        accountType: 'member',
        roles: [],
      },
      {
        id: 'm-disabled',
        fullName: 'Ibrahima Fall',
        phone: '772222222',
        memberNumber: 'DH-008',
        joinedAt: '2026-01-16T00:00:00.000Z',
        status: 'disabled',
        accountType: 'member',
        roles: [],
      },
    ];
    vi.spyOn(membersApi, 'list').mockResolvedValue(members);
    const cardSpy = vi.spyOn(memberCardApi, 'fetchMemberCard').mockResolvedValue(sampleCard);

    renderWithQuery(<MembersPage isDieuwrigne={false} />);

    await waitFor(() => {
      expect(screen.getAllByText('Aminata Ndiaye').length).toBeGreaterThan(0);
    });

    // Only one "Carte" button in the list (for active member, none for disabled)
    const cardButtons = screen.getAllByRole('button', { name: /^Carte$/i });
    expect(cardButtons).toHaveLength(1);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    await userEvent.click(cardButtons[0]);

    const dialog = screen.getByRole('dialog');
    await waitFor(() => {
      expect(cardSpy).toHaveBeenCalledWith('m-active', expect.any(AbortSignal));
      expect(within(dialog).getByText('Dahira Al-Azhar')).toBeInTheDocument();
    });
    await userEvent.click(within(dialog).getAllByRole('button', { name: /Fermer/i })[0]);

    // Selecting disabled member displays clear informational notice in detail panel
    await userEvent.click(screen.getByText('Ibrahima Fall'));
    expect(screen.getByText(/Carte de membre indisponible \(compte désactivé\)/i)).toBeInTheDocument();
  });

  it('L3-05, L3-08, L3-13: MySpacePage exposes Collectes, Diayante (with DeclareDiayanteModal) and Ma carte tabs', async () => {
    vi.spyOn(membersApi, 'getMe').mockResolvedValue({
      id: 'm-1',
      fullName: 'Aminata Ndiaye',
      phone: '771111111',
      memberNumber: 'DH-007',
      joinedAt: '2026-01-15T00:00:00.000Z',
      status: 'active',
      accountType: 'member',
      roles: [],
    });
    vi.spyOn(collectionsApi, 'getMe').mockResolvedValue(myCollectionsFixture);
    vi.spyOn(diayanteApi, 'getMe').mockResolvedValue(myDiayanteFixture);
    vi.spyOn(diayanteApi, 'listCampaigns').mockResolvedValue([openCampaignFixture]);
    vi.spyOn(memberCardApi, 'fetchMyMemberCard').mockResolvedValue(sampleCard);
    const printSpy = vi.spyOn(window, 'print').mockImplementation(() => {});

    renderWithQuery(<MySpacePage />);

    await waitFor(() => {
      expect(screen.getByText('Aminata Ndiaye')).toBeInTheDocument();
    });

    // Tab: Collectes
    await userEvent.click(screen.getByRole('tab', { name: /^Collectes$/i }));
    await waitFor(() => {
      expect(screen.getByText('Collecte Magal 2026')).toBeInTheDocument();
    });
    expect(screen.getByText(/REC-COL-007/i)).toBeInTheDocument();
    expect(screen.getAllByText(/3[\s\u202f]000 FCFA/).length).toBeGreaterThan(0);

    // Tab: Diayante + on-demand DeclareDiayanteModal
    await userEvent.click(screen.getByRole('tab', { name: /^Diayante$/i }));
    await waitFor(() => {
      expect(screen.getByText('Ziar Touba 2026')).toBeInTheDocument();
    });
    expect(screen.getByText('Entraide dahira')).toBeInTheDocument();
    expect(screen.getByText(/REC-DIA-009/i)).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: /Faire un Diayante/i }));
    const declareDialog = screen.getByRole('dialog');
    expect(within(declareDialog).getByText(/Déclarer un Diayante/i)).toBeInTheDocument();
    await userEvent.click(within(declareDialog).getByRole('button', { name: /^Annuler$/i }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    // Tab: Ma carte
    await userEvent.click(screen.getByRole('tab', { name: /^Ma carte$/i }));
    await waitFor(() => {
      expect(screen.getByText('Dahira Al-Azhar')).toBeInTheDocument();
    });
    expect(screen.getByText('DH-007')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /Imprimer ma carte/i }));
    expect(printSpy).toHaveBeenCalledTimes(1);
  });
});
