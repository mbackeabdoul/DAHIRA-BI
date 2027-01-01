import { afterEach, describe, expect, it, vi } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { cashApi } from '../api/cash.api';
import { ApiError } from '../api/httpClient';
import { membersApi } from '../api/members.api';
import type { CashEntriesResponse } from '../api/types';
import { financeMembersApi } from '../features/cash/financeMembersApi';
import { CashPage } from '../features/cash/pages/CashPage';
import { collectionsApi } from '../features/collections/collectionsApi';
import { CollectionsPage } from '../features/collections/CollectionsPage';
import {
  closedCollectionFixture,
  financeActiveMembersFixture,
  makeCashEntryFixture,
  openCollectionDetailFixture,
  openCollectionFixture,
} from './lot3Fixtures';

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

afterEach(() => {
  vi.restoreAllMocks();
});

describe('Frontend TDD — Lot 3 C1 : Collectes & mise à jour Caisse', () => {
  it('L3-03: lists collections with server progress bars and filters by open/closed', async () => {
    const listSpy = vi
      .spyOn(collectionsApi, 'list')
      .mockResolvedValueOnce([openCollectionFixture, closedCollectionFixture])
      .mockResolvedValueOnce([openCollectionFixture])
      .mockResolvedValueOnce([closedCollectionFixture]);

    renderWithQuery(<CollectionsPage />);

    await waitFor(() => {
      expect(screen.getAllByText('Collecte Magal 2026').length).toBeGreaterThan(0);
    });
    expect(screen.getAllByText('70 %').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Clôturée').length).toBeGreaterThan(0);

    await userEvent.click(screen.getByRole('button', { name: /^Ouvertes$/i }));
    await waitFor(() => {
      expect(listSpy).toHaveBeenCalledWith({ status: 'open' }, expect.any(AbortSignal));
    });

    await userEvent.click(screen.getByRole('button', { name: /^Clôturées$/i }));
    await waitFor(() => {
      expect(listSpy).toHaveBeenCalledWith({ status: 'closed' }, expect.any(AbortSignal));
    });
  });

  it('L3-01: opens CreateCollectionModal using fetchActiveFinanceMembers (never membersApi.list) and shows load error', async () => {
    vi.spyOn(collectionsApi, 'list').mockResolvedValue([]);
    const membersListSpy = vi.spyOn(membersApi, 'list');
    const financeMembersSpy = vi
      .spyOn(financeMembersApi, 'fetchActiveFinanceMembers')
      .mockRejectedValueOnce(new ApiError(500, 'INTERNAL_ERROR', 'Erreur chargement membres actifs.'))
      .mockResolvedValueOnce(financeActiveMembersFixture);
    const createSpy = vi.spyOn(collectionsApi, 'create').mockResolvedValue(openCollectionFixture);

    renderWithQuery(<CollectionsPage />);
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Nouvelle collecte/i })).toBeInTheDocument();
    });

    await userEvent.click(screen.getByRole('button', { name: /Nouvelle collecte/i }));
    let dialog = screen.getByRole('dialog');
    await userEvent.selectOptions(within(dialog).getByLabelText(/Portée/i), 'selected');

    await waitFor(() => {
      expect(within(dialog).getByText(/Erreur chargement membres actifs/i)).toBeInTheDocument();
    });
    expect(membersListSpy).not.toHaveBeenCalled();

    await userEvent.click(within(dialog).getByRole('button', { name: /^Annuler$/i }));
    await userEvent.click(screen.getByRole('button', { name: /Nouvelle collecte/i }));
    dialog = screen.getByRole('dialog');

    await userEvent.type(within(dialog).getByLabelText(/Nom de la collecte/i), 'Achat sono');
    await userEvent.type(within(dialog).getByLabelText(/Objectif global/i), '50000');
    await userEvent.selectOptions(within(dialog).getByLabelText(/Portée/i), 'selected');

    await waitFor(() => {
      expect(within(dialog).getByText(/Aminata Ndiaye/i)).toBeInTheDocument();
    });
    expect(financeMembersSpy).toHaveBeenCalled();
    expect(membersListSpy).not.toHaveBeenCalled();
    await userEvent.click(within(dialog).getByLabelText(/Aminata Ndiaye/i));
    await userEvent.click(within(dialog).getByRole('button', { name: /Créer la collecte/i }));

    await waitFor(() => {
      expect(createSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          name: 'Achat sono',
          targetAmount: 50000,
          scope: 'selected',
          participantMemberIds: ['m-1'],
        }),
      );
    });
  });

  it('L3-02 & L3-03 & RM-08: opens detail separating disabled accounts, keeps payment selector independent of filter, records payment', async () => {
    const detailWithUnpaid = {
      ...openCollectionDetailFixture,
      summary: { ...openCollectionDetailFixture.summary, activeParticipantsCount: 3, unpaidActiveCount: 1 },
      participants: [
        ...openCollectionDetailFixture.participants,
        {
          memberId: 'm-4',
          fullName: 'Oumar Ba',
          memberNumber: 'DH-004',
          memberStatus: 'active' as const,
          expectedAmount: 5000,
          paidAmount: 0,
          remainingAmount: 5000,
          status: 'unpaid' as const,
        },
      ],
    };
    vi.spyOn(collectionsApi, 'list').mockResolvedValue([openCollectionFixture]);
    vi.spyOn(collectionsApi, 'getDetail').mockImplementation(async (_id, params) => {
      if (!params?.participantStatus) return detailWithUnpaid;
      return {
        ...detailWithUnpaid,
        participants: detailWithUnpaid.participants.filter((p) => p.status === params.participantStatus),
      };
    });
    const paySpy = vi
      .spyOn(collectionsApi, 'recordPayment')
      .mockRejectedValueOnce(
        new ApiError(409, 'RECEIPT_REFERENCE_ALREADY_EXISTS', 'Cette référence de reçu est déjà utilisée dans cette dahira.'),
      )
      .mockRejectedValueOnce(
        new ApiError(409, 'COLLECTION_CLOSED', 'Cette collecte est clôturée et n’accepte plus de paiements.'),
      )
      .mockResolvedValueOnce({
        payment: openCollectionDetailFixture.payments[0],
        cashEntry: makeCashEntryFixture({ amount: 3000, receiptReference: 'REC-COL-002', collectionPaymentId: 'cp-2' }),
        collectionProgress: { totalCollected: 10000, remainingAmount: 0, progressPercent: 100 },
      });

    renderWithQuery(<CollectionsPage />);
    await waitFor(() => expect(screen.getAllByRole('button', { name: /Détails/i }).length).toBeGreaterThan(0));
    await userEvent.click(screen.getAllByRole('button', { name: /Détails/i })[0]);

    const detailDialog = await screen.findByRole('dialog');
    expect(within(detailDialog).getAllByText(/Compte désactivé/i).length).toBeGreaterThan(0);
    expect(within(detailDialog).getAllByText(/Partiel/i).length).toBeGreaterThan(0);

    // Filter participants table on "Payés" -> unpaid active member "Oumar Ba" must remain available in payment modal
    await userEvent.click(within(detailDialog).getByRole('button', { name: /^Payés$/i }));
    await waitFor(() => {
      expect(within(detailDialog).queryByText('Oumar Ba')).not.toBeInTheDocument();
    });

    await userEvent.click(within(detailDialog).getByRole('button', { name: /Enregistrer un paiement/i }));
    const dialogs = screen.getAllByRole('dialog');
    const payDialog = dialogs[dialogs.length - 1];

    const memberSelect = within(payDialog).getByLabelText(/Membre actif/i);
    expect(within(memberSelect).queryByText(/Ibrahima Fall/i)).not.toBeInTheDocument();
    expect(within(memberSelect).getByText(/Oumar Ba/i)).toBeInTheDocument();
    expect(within(memberSelect).getByText(/Moussa Diop/i)).toBeInTheDocument();

    await userEvent.selectOptions(memberSelect, 'm-2');
    await userEvent.clear(within(payDialog).getByLabelText(/Montant \(FCFA\)/i));
    await userEvent.type(within(payDialog).getByLabelText(/Montant \(FCFA\)/i), '3000');
    await userEvent.type(within(payDialog).getByLabelText(/Référence de reçu/i), 'REC-COL-001');
    await userEvent.click(within(payDialog).getByRole('button', { name: /Valider le paiement/i }));

    await waitFor(() => {
      expect(within(payDialog).getByText(/référence de reçu est déjà utilisée/i)).toBeInTheDocument();
    });

    await userEvent.click(within(payDialog).getByRole('button', { name: /Valider le paiement/i }));
    await waitFor(() => {
      expect(within(payDialog).getByText(/collecte est clôturée/i)).toBeInTheDocument();
    });

    await userEvent.clear(within(payDialog).getByLabelText(/Référence de reçu/i));
    await userEvent.type(within(payDialog).getByLabelText(/Référence de reçu/i), 'REC-COL-002');
    await userEvent.click(within(payDialog).getByRole('button', { name: /Valider le paiement/i }));

    await waitFor(() => expect(paySpy).toHaveBeenCalledTimes(3));
  });

  it('L3-04 & RM-12: closes collection definitively and hides payment button on closed collection', async () => {
    vi.spyOn(collectionsApi, 'list').mockResolvedValue([openCollectionFixture, closedCollectionFixture]);
    vi.spyOn(collectionsApi, 'getDetail')
      .mockResolvedValueOnce(openCollectionDetailFixture)
      .mockResolvedValueOnce({ ...openCollectionDetailFixture, collection: closedCollectionFixture });
    const closeSpy = vi.spyOn(collectionsApi, 'close').mockResolvedValue(closedCollectionFixture);

    renderWithQuery(<CollectionsPage />);
    await waitFor(() => expect(screen.getAllByRole('button', { name: /Détails/i }).length).toBeGreaterThan(0));
    await userEvent.click(screen.getAllByRole('button', { name: /Détails/i })[0]);

    const detailDialog = await screen.findByRole('dialog');
    await userEvent.click(within(detailDialog).getByRole('button', { name: /Clôturer la collecte/i }));

    const dialogs = screen.getAllByRole('dialog');
    const closeDialog = dialogs[dialogs.length - 1];
    expect(within(closeDialog).getAllByText(/définitive/i).length).toBeGreaterThan(0);
    await userEvent.click(within(closeDialog).getByRole('button', { name: /Confirmer la clôture définitive/i }));

    await waitFor(() => expect(closeSpy).toHaveBeenCalledWith('col-1'));
    await waitFor(() => {
      expect(within(detailDialog).queryByRole('button', { name: /Enregistrer un paiement/i })).not.toBeInTheDocument();
      expect(within(detailDialog).getAllByText('Clôturée').length).toBeGreaterThan(0);
    });
  });

  it('L3-09: CashPage supports collection/diayante filters, displays totals and coupled cancellation feedback', async () => {
    const entry = makeCashEntryFixture({
      id: 'ce-col-1',
      amount: 10000,
      receiptReference: 'REC-COL-10',
      collectionPaymentId: 'cp-10',
    });
    const cashData: CashEntriesResponse = {
      balance: 30000,
      totals: {
        sassMonthlyIn: 5000,
        collectionIn: 10000,
        diayanteIn: 15000,
        manualIn: 0,
        totalIn: 30000,
        expensesOut: 0,
        netPeriod: 30000,
      },
      entries: [entry],
    };
    const listSpy = vi.spyOn(cashApi, 'listEntries').mockResolvedValue(cashData);
    vi.spyOn(cashApi, 'cancelEntry').mockResolvedValue({
      reversalEntry: { ...entry, id: 'rev-1', entryType: 'reversal', direction: 'out', receiptReference: 'ANN-REC-COL-10' },
      cancelledEntryId: 'ce-col-1',
      cancelledSassPaymentId: null,
      cancelledCollectionPaymentId: 'cp-10',
      cancelledDiayanteDonationId: null,
      balance: 20000,
    });

    renderWithQuery(<CashPage />);
    await waitFor(() => expect(screen.getAllByText('REC-COL-10').length).toBeGreaterThan(0));

    expect(screen.getByText(/15[\s\u202f]000 FCFA/)).toBeInTheDocument();
    await userEvent.selectOptions(screen.getByLabelText(/Type d’écriture/i), 'diayante');
    await waitFor(() => {
      expect(listSpy).toHaveBeenCalledWith(expect.objectContaining({ type: 'diayante' }), expect.any(AbortSignal));
    });

    await userEvent.click(screen.getAllByRole('button', { name: /^Annuler$/i })[0]);
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getAllByText(/paiement de collecte/i).length).toBeGreaterThan(0);
    await userEvent.type(within(dialog).getByLabelText(/Motif d’annulation/i), 'Doublon');
    await userEvent.click(within(dialog).getByRole('button', { name: /Confirmer l’annulation/i }));

    await waitFor(() => {
      expect(screen.getByText(/paiement de collecte lié a été annulé/i)).toBeInTheDocument();
    });
  });
});
