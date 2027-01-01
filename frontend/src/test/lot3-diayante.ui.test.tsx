import { afterEach, describe, expect, it, vi } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ApiError } from '../api/httpClient';
import { membersApi } from '../api/members.api';
import { financeMembersApi } from '../features/cash/financeMembersApi';
import { DeclareDiayanteModal } from '../features/diayante/DeclareDiayanteModal';
import { diayanteApi } from '../features/diayante/diayanteApi';
import { DiayantePage } from '../features/diayante/DiayantePage';
import {
  confirmedDonationFixture,
  donationsResponseFixture,
  financeActiveMembersFixture,
  makeCashEntryFixture,
  openCampaignFixture,
  pendingDonationFixture,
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

describe('Frontend TDD — Lot 3 C1 : Diayante & DeclareDiayanteModal', () => {
  it('L3-06: creates a Diayante campaign in modal and closes an open campaign', async () => {
    vi.spyOn(diayanteApi, 'listCampaigns').mockResolvedValue([openCampaignFixture]);
    vi.spyOn(diayanteApi, 'listDonations').mockResolvedValue(donationsResponseFixture);
    const createSpy = vi.spyOn(diayanteApi, 'createCampaign').mockResolvedValue({
      ...openCampaignFixture,
      id: 'camp-2',
      name: 'Solidarité Ramadan',
    });
    const closeSpy = vi.spyOn(diayanteApi, 'closeCampaign').mockResolvedValue({
      ...openCampaignFixture,
      status: 'closed',
      closedAt: '2026-05-20T10:00:00.000Z',
    });

    renderWithQuery(<DiayantePage />);
    await waitFor(() => expect(screen.getAllByText('Ziar Touba 2026').length).toBeGreaterThan(0));

    await userEvent.click(screen.getByRole('button', { name: /Nouvelle campagne/i }));
    const dialog = screen.getByRole('dialog');
    await userEvent.type(within(dialog).getByLabelText(/Nom de la campagne/i), 'Solidarité Ramadan');
    await userEvent.type(within(dialog).getByLabelText(/Objectif indicatif/i), '200000');
    await userEvent.click(within(dialog).getByRole('button', { name: /Créer la campagne/i }));

    await waitFor(() => {
      expect(createSpy).toHaveBeenCalledWith(
        expect.objectContaining({ name: 'Solidarité Ramadan', targetAmount: 200000 }),
      );
    });

    await userEvent.click(screen.getByRole('button', { name: /^Clôturer$/i }));
    const confirmDialog = screen.getByRole('dialog');
    await userEvent.click(within(confirmDialog).getByRole('button', { name: /Confirmer la clôture/i }));
    await waitFor(() => expect(closeSpy).toHaveBeenCalledWith('camp-1'));
  });

  it('L3-07: filters donations by status and confirms a pending promise with receiptReference', async () => {
    vi.spyOn(diayanteApi, 'listCampaigns').mockResolvedValue([openCampaignFixture]);
    const listDonationsSpy = vi.spyOn(diayanteApi, 'listDonations').mockResolvedValue(donationsResponseFixture);
    const confirmSpy = vi.spyOn(diayanteApi, 'confirmDonation').mockResolvedValue({
      donation: { ...pendingDonationFixture, status: 'confirmed', receiptReference: 'REC-DIA-010' },
      cashEntry: makeCashEntryFixture({
        entryType: 'diayante',
        amount: 10000,
        receiptReference: 'REC-DIA-010',
        diayanteDonationId: 'don-1',
      }),
    });

    renderWithQuery(<DiayantePage />);
    await waitFor(() => expect(screen.getAllByText('Aminata Ndiaye').length).toBeGreaterThan(0));

    await userEvent.click(screen.getByRole('button', { name: /En attente/i }));
    await waitFor(() => {
      expect(listDonationsSpy).toHaveBeenCalledWith({ status: 'pending' }, expect.any(AbortSignal));
    });

    await userEvent.click(screen.getByRole('button', { name: /Confirmés/i }));
    await waitFor(() => {
      expect(listDonationsSpy).toHaveBeenCalledWith({ status: 'confirmed' }, expect.any(AbortSignal));
    });

    await userEvent.click(screen.getByRole('button', { name: /Annulés/i }));
    await waitFor(() => {
      expect(listDonationsSpy).toHaveBeenCalledWith({ status: 'cancelled' }, expect.any(AbortSignal));
    });

    const confirmButtons = screen.getAllByRole('button', { name: /^Confirmer$/i });
    expect(confirmButtons.length).toBe(2);
    await userEvent.click(confirmButtons[0]);

    const dialog = screen.getByRole('dialog');
    await userEvent.type(within(dialog).getByLabelText(/Référence de reçu/i), 'REC-DIA-010');
    await userEvent.click(within(dialog).getByRole('button', { name: /Confirmer l’encaissement/i }));

    await waitFor(() => {
      expect(confirmSpy).toHaveBeenCalledWith(
        'don-1',
        expect.objectContaining({ receiptReference: 'REC-DIA-010' }),
      );
    });
  });

  it('L3-07 & RM-08: records direct donation via fetchActiveFinanceMembers (never membersApi.list) and shows load/duplicate errors', async () => {
    vi.spyOn(diayanteApi, 'listCampaigns').mockResolvedValue([openCampaignFixture]);
    vi.spyOn(diayanteApi, 'listDonations').mockResolvedValue(donationsResponseFixture);
    const membersListSpy = vi.spyOn(membersApi, 'list');
    const financeMembersSpy = vi
      .spyOn(financeMembersApi, 'fetchActiveFinanceMembers')
      .mockRejectedValueOnce(new ApiError(500, 'INTERNAL_ERROR', 'Impossible de charger les membres actifs.'))
      .mockResolvedValueOnce(financeActiveMembersFixture);
    const directSpy = vi
      .spyOn(diayanteApi, 'createDirectDonation')
      .mockRejectedValueOnce(
        new ApiError(409, 'RECEIPT_REFERENCE_ALREADY_EXISTS', 'Cette référence de reçu est déjà utilisée dans cette dahira.'),
      )
      .mockResolvedValueOnce({
        donation: confirmedDonationFixture,
        cashEntry: makeCashEntryFixture({
          entryType: 'diayante',
          amount: 5000,
          receiptReference: 'REC-DIA-099',
          diayanteDonationId: 'don-2',
        }),
      });

    renderWithQuery(<DiayantePage />);
    await waitFor(() => expect(screen.getByRole('button', { name: /Enregistrer un don/i })).toBeInTheDocument());

    await userEvent.click(screen.getByRole('button', { name: /Enregistrer un don/i }));
    let dialog = screen.getByRole('dialog');
    await waitFor(() => {
      expect(within(dialog).getByText(/Impossible de charger les membres actifs/i)).toBeInTheDocument();
    });
    expect(membersListSpy).not.toHaveBeenCalled();

    await userEvent.click(within(dialog).getByRole('button', { name: /^Annuler$/i }));
    await userEvent.click(screen.getByRole('button', { name: /Enregistrer un don/i }));
    dialog = screen.getByRole('dialog');
    await waitFor(() => expect(within(dialog).getByText(/Moussa Diop/i)).toBeInTheDocument());
    expect(financeMembersSpy).toHaveBeenCalled();
    expect(membersListSpy).not.toHaveBeenCalled();

    await userEvent.selectOptions(within(dialog).getByLabelText(/Membre actif/i), 'm-2');
    await userEvent.type(within(dialog).getByLabelText(/Cause libre/i), 'Entraide');
    await userEvent.type(within(dialog).getByLabelText(/Montant \(FCFA\)/i), '5000');
    await userEvent.type(within(dialog).getByLabelText(/Référence de reçu/i), 'REC-DIA-001');
    await userEvent.click(within(dialog).getByRole('button', { name: /Enregistrer le don/i }));

    await waitFor(() => {
      expect(within(dialog).getByText(/référence de reçu est déjà utilisée/i)).toBeInTheDocument();
    });

    await userEvent.clear(within(dialog).getByLabelText(/Référence de reçu/i));
    await userEvent.type(within(dialog).getByLabelText(/Référence de reçu/i), 'REC-DIA-099');
    await userEvent.click(within(dialog).getByRole('button', { name: /Enregistrer le don/i }));

    await waitFor(() => {
      expect(directSpy).toHaveBeenLastCalledWith(
        expect.objectContaining({
          memberId: 'm-2',
          causeLabel: 'Entraide',
          amount: 5000,
          receiptReference: 'REC-DIA-099',
        }),
      );
    });
  });

  it('Q1: DeclareDiayanteModal lets member declare a pending promise without receipt reference', async () => {
    vi.spyOn(diayanteApi, 'listCampaigns').mockResolvedValue([openCampaignFixture]);
    const declareSpy = vi.spyOn(diayanteApi, 'declarePromise').mockResolvedValue(pendingDonationFixture);
    const onClose = vi.fn();

    renderWithQuery(<DeclareDiayanteModal onClose={onClose} />);
    const dialog = screen.getByRole('dialog');

    expect(within(dialog).getByText(/En attente de confirmation trésorerie/i)).toBeInTheDocument();
    expect(within(dialog).queryByLabelText(/Référence de reçu/i)).not.toBeInTheDocument();

    await waitFor(() => expect(within(dialog).getByText('Ziar Touba 2026')).toBeInTheDocument());
    await userEvent.selectOptions(within(dialog).getByLabelText(/Campagne/i), 'camp-1');
    await userEvent.type(within(dialog).getByLabelText(/Montant \(FCFA\)/i), '10000');
    await userEvent.click(within(dialog).getByRole('button', { name: /Déclarer ma promesse/i }));

    await waitFor(() => {
      expect(declareSpy).toHaveBeenCalledWith({
        campaignId: 'camp-1',
        causeLabel: undefined,
        amount: 10000,
      });
      expect(onClose).toHaveBeenCalledTimes(1);
    });
  });
});
