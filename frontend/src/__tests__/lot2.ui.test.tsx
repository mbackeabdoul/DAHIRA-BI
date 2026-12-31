import { afterEach, describe, expect, it, vi } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ApiError, httpClient } from '../api/httpClient';
import { cashApi } from '../api/cash.api';
import { membersApi } from '../api/members.api';
import { sassApi } from '../api/sass.api';
import type {
  CashEntriesResponse,
  CashSummaryDto,
  CsvConfirmResponse,
  CsvPreviewResponse,
  SassMemberHistoryResponse,
  SassOverviewResponse,
} from '../api/types';
import { AppShell } from '../components/AppShell';
import { MemberCashSummaryCard } from '../features/cash/components/MemberCashSummaryCard';
import { CashPage } from '../features/cash/pages/CashPage';
import { MembersCsvImportModal } from '../features/members/components/MembersCsvImportModal';
import {
  useCreateMember,
  useUpdateMember,
  useUpdateMemberStatus,
} from '../features/members/hooks/useMembers';
import { MembersPage } from '../features/members/pages/MembersPage';
import { MySpacePage } from '../features/members/pages/MySpacePage';
import { SASS_QUERY_KEY } from '../features/sass/hooks/useSass';
import { SassPage } from '../features/sass/pages/SassPage';
import { getCurrentYearMonth } from '../lib/format';

function createTestQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: 0 },
      mutations: { retry: false },
    },
  });
}

function renderWithQuery(ui: React.ReactElement) {
  const qc = createTestQueryClient();
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>{ui}</MemoryRouter>
    </QueryClientProvider>,
  );
}

afterEach(() => {
  vi.restoreAllMocks();
});

const sampleCashEntries: CashEntriesResponse = {
  balance: 45000,
  totals: {
    sassMonthlyIn: 50000,
    manualIn: 10000,
    totalIn: 60000,
    expensesOut: 15000,
    netPeriod: 45000,
  },
  entries: [
    {
      id: 'entry-sass-1',
      direction: 'in',
      entryType: 'sass_monthly',
      category: null,
      amount: 5000,
      label: 'Sass mensuel — Moussa Diop',
      receiptReference: 'REC-SASS-001',
      occurredAt: '2026-03-10T10:00:00.000Z',
      createdBy: { accountId: 'acc-1', fullName: 'Trésorier Fall' },
      isCancelled: false,
      reversalOfEntryId: null,
      reversedByEntryId: null,
      cancellationReason: null,
      sassPaymentId: 'pay-sass-1',
      createdAt: '2026-03-10T10:00:00.000Z',
    },
    {
      id: 'entry-exp-1',
      direction: 'out',
      entryType: 'expense',
      category: 'utilities',
      amount: 15000,
      label: 'Facture électricité dahira',
      receiptReference: 'DEP-001',
      occurredAt: '2026-03-12T12:00:00.000Z',
      createdBy: { accountId: 'acc-1', fullName: 'Trésorier Fall' },
      isCancelled: true,
      reversalOfEntryId: null,
      reversedByEntryId: 'entry-rev-1',
      cancellationReason: null,
      sassPaymentId: null,
      createdAt: '2026-03-12T12:00:00.000Z',
    },
    {
      id: 'entry-rev-1',
      direction: 'in',
      entryType: 'reversal',
      category: null,
      amount: 15000,
      label: 'Annulation — Facture électricité dahira',
      receiptReference: 'ANN-DEP-001',
      occurredAt: '2026-03-13T09:00:00.000Z',
      createdBy: { accountId: 'acc-1', fullName: 'Trésorier Fall' },
      isCancelled: false,
      reversalOfEntryId: 'entry-exp-1',
      reversedByEntryId: null,
      cancellationReason: 'Doublon de saisie',
      sassPaymentId: null,
      createdAt: '2026-03-13T09:00:00.000Z',
    },
  ],
};

const sampleSassOverview: SassOverviewResponse = {
  month: '2026-03',
  config: {
    monthlyAmount: 2000,
    currentMonthAmount: 2000,
    nextMonthAmount: 2000,
    nextEffectiveFromMonth: null,
    dueDay: 10,
    lateThresholdMonths: 2,
    firstConfiguredMonth: '2026-01',
    rates: [{ effectiveFromMonth: '2026-01', monthlyAmount: 2000 }],
  },
  summary: {
    totalActiveMembers: 3,
    eligibleMembersCount: 2,
    upToDateCount: 1,
    partialCount: 0,
    lateCount: 1,
    exemptCount: 1,
    pendingCount: 0,
    disabledMembersCount: 1,
    totalExpectedAmount: 4000,
    totalCollectedAmount: 2000,
    collectionRatePercent: 50,
    upToDateMembersRatePercent: 50,
  },
  members: [
    {
      memberId: 'm-1',
      fullName: 'Aminata Ndiaye',
      memberNumber: 'DH-001',
      memberStatus: 'active',
      monthStatus: 'up_to_date',
      sassStatus: 'up_to_date',
      expectedAmount: 2000,
      paidAmount: 2000,
      remainingAmount: 0,
      unpaidDueMonthsCount: 0,
      exemptionId: null,
      exemptionReason: null,
    },
    {
      memberId: 'm-2',
      fullName: 'Moussa Diop',
      memberNumber: 'DH-002',
      memberStatus: 'active',
      monthStatus: 'late',
      sassStatus: 'late',
      expectedAmount: 2000,
      paidAmount: 0,
      remainingAmount: 2000,
      unpaidDueMonthsCount: 2,
      exemptionId: null,
      exemptionReason: null,
    },
    {
      memberId: 'm-3',
      fullName: 'Ibrahima Fall',
      memberNumber: 'DH-003',
      memberStatus: 'disabled',
      monthStatus: null,
      sassStatus: null,
      expectedAmount: 0,
      paidAmount: 0,
      remainingAmount: 0,
      unpaidDueMonthsCount: 0,
      exemptionId: null,
      exemptionReason: null,
    },
  ],
};

describe('Frontend TDD — Lot 2 : Caisse immuable, Sass mensuel, Import CSV & Espace membre', () => {
  it('RM-09 & RM-10 & Q3: CashPage has no Edit/Delete buttons and opens on-demand Cancel modal requiring reason with Sass warning', async () => {
    vi.spyOn(cashApi, 'listEntries').mockResolvedValue(sampleCashEntries);
    const cancelSpy = vi.spyOn(cashApi, 'cancelEntry').mockResolvedValue({
      reversalEntry: {
        ...sampleCashEntries.entries[0],
        id: 'entry-rev-sass',
        direction: 'out',
        entryType: 'reversal',
        receiptReference: 'ANN-REC-SASS-001',
        reversalOfEntryId: 'entry-sass-1',
        cancellationReason: 'Erreur de montant',
      },
      cancelledEntryId: 'entry-sass-1',
      cancelledSassPaymentId: 'pay-sass-1',
      balance: 40000,
    });

    renderWithQuery(<CashPage />);

    await waitFor(() => {
      expect(screen.getAllByText('REC-SASS-001').length).toBeGreaterThan(0);
    });

    // Immutability banner visible
    expect(
      screen.getByText(/aucune écriture ne peut être modifiée ni supprimée/i),
    ).toBeInTheDocument();

    // RM-09: strictly no Modifier or Supprimer buttons
    expect(screen.queryByRole('button', { name: /modifier/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /supprimer/i })).not.toBeInTheDocument();

    // No permanently mounted cancel form before clicking "Annuler"
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    // Only the active non-reversal entry has an "Annuler" button (rendered in desktop table + mobile card -> 2 matching buttons for entry-sass-1, 0 for cancelled/reversal)
    const cancelButtons = screen.getAllByRole('button', { name: /^Annuler$/i });
    expect(cancelButtons.length).toBe(2);

    await userEvent.click(cancelButtons[0]);

    const dialog = screen.getByRole('dialog');
    // Q3 warning when linked to a Sass payment
    expect(
      within(dialog).getAllByText(/recalcul|paiement Sass/i).length,
    ).toBeGreaterThan(0);

    // RM-10 invalid case: empty reason blocked without calling API
    const confirmBtn = within(dialog).getByRole('button', { name: /Confirmer l’annulation/i });
    await userEvent.click(confirmBtn);
    expect(cancelSpy).not.toHaveBeenCalled();
    expect(within(dialog).getByText('Le motif d’annulation est obligatoire.')).toBeInTheDocument();

    // RM-10 valid case: accessible label + reason submitted
    const reasonInput = within(dialog).getByLabelText(/Motif d’annulation/i);
    await userEvent.type(reasonInput, 'Erreur de montant');
    await userEvent.click(confirmBtn);

    await waitFor(() => {
      expect(cancelSpy).toHaveBeenCalledWith('entry-sass-1', 'Erreur de montant');
    });
  });

  it('RM-11 / Q1: CashPage expense modal shows available balance and displays INSUFFICIENT_BALANCE error from server', async () => {
    vi.spyOn(cashApi, 'listEntries').mockResolvedValue(sampleCashEntries);
    const expenseSpy = vi
      .spyOn(cashApi, 'createExpense')
      .mockRejectedValue(
        new ApiError(409, 'INSUFFICIENT_BALANCE', 'Solde de caisse insuffisant pour enregistrer cette dépense.'),
      );

    renderWithQuery(<CashPage />);

    await waitFor(() => {
      expect(screen.getAllByText('REC-SASS-001').length).toBeGreaterThan(0);
    });

    await userEvent.click(screen.getByRole('button', { name: /Enregistrer une dépense/i }));
    const dialog = screen.getByRole('dialog');

    expect(within(dialog).getByText(/Solde disponible/i)).toBeInTheDocument();

    await userEvent.type(within(dialog).getByLabelText(/Montant \(FCFA\)/i), '90000');
    await userEvent.selectOptions(within(dialog).getByLabelText(/Catégorie/i), 'rent');
    await userEvent.type(within(dialog).getByLabelText(/Libellé/i), 'Loyer salle');
    await userEvent.type(within(dialog).getByLabelText(/Référence de reçu/i), 'DEP-999');

    await userEvent.click(within(dialog).getByRole('button', { name: /Enregistrer la dépense/i }));

    await waitFor(() => {
      expect(expenseSpy).toHaveBeenCalledTimes(1);
      expect(
        within(dialog).getByText(/Solde de caisse insuffisant/i),
      ).toBeInTheDocument();
    });
  });

  it('Q2 & RM-05: MemberCashSummaryCard displays only aggregated totals and non-nominative notice', async () => {
    const summary: CashSummaryDto = {
      month: '2026-03',
      monthlyTotalIn: 120000,
      monthlyTotalOut: 35000,
      balance: 285000,
    };
    vi.spyOn(cashApi, 'getSummary').mockResolvedValue(summary);

    renderWithQuery(<MemberCashSummaryCard />);

    await waitFor(() => {
      expect(screen.getByText(/285[\s\u202f]000 FCFA/)).toBeInTheDocument();
    });

    expect(screen.getByText(/Solde actuel/i)).toBeInTheDocument();
    expect(screen.getByText(/Entrées du mois/i)).toBeInTheDocument();
    expect(screen.getByText(/Dépenses du mois/i)).toBeInTheDocument();
    expect(
      screen.getByText(/Totaux globaux uniquement — aucune écriture nominative/i),
    ).toBeInTheDocument();
    expect(screen.getByLabelText(/Mois de synthèse/i)).toBeInTheDocument();
    // No nominative entry references or member lists
    expect(screen.queryByText(/REC-SASS-001/i)).not.toBeInTheDocument();
  });

  it('L2-11 & L2-12 & Q4: MembersCsvImportModal runs 3 sequential steps, blocks confirm when 0 valid rows, displays one-time passwords and purges memory on close', async () => {
    const previewInvalidOnly: CsvPreviewResponse = {
      summary: { totalRows: 1, validCount: 0, errorCount: 1 },
      rows: [
        {
          rowNumber: 2,
          fullName: '',
          phone: '123',
          normalizedPhone: null,
          joinedAt: null,
          status: 'error',
          errors: [{ code: 'INVALID_PHONE', message: 'Numéro de téléphone invalide.' }],
        },
      ],
    };

    const previewMixed: CsvPreviewResponse = {
      summary: { totalRows: 2, validCount: 1, errorCount: 1 },
      rows: [
        {
          rowNumber: 2,
          fullName: 'Fatou Sarr',
          phone: '771112233',
          normalizedPhone: '771112233',
          joinedAt: '2026-01-15T00:00:00.000Z',
          status: 'valid',
          errors: [],
        },
        {
          rowNumber: 3,
          fullName: 'Doublon Test',
          phone: '770000000',
          normalizedPhone: '770000000',
          joinedAt: null,
          status: 'error',
          errors: [
            {
              code: 'PHONE_ALREADY_EXISTS',
              message: 'Ce numéro de téléphone est déjà associé à un compte.',
            },
          ],
        },
      ],
    };

    const confirmRes: CsvConfirmResponse = {
      summary: { totalRows: 2, createdCount: 1, skippedCount: 1 },
      created: [
        {
          rowNumber: 2,
          member: {
            id: 'm-new-1',
            fullName: 'Fatou Sarr',
            phone: '771112233',
            memberNumber: 'DH-010',
            joinedAt: '2026-01-15T00:00:00.000Z',
            status: 'active',
            accountType: 'member',
            roles: [],
          },
          temporaryPassword: 'Tmp-Csv-Secret-99',
        },
      ],
      skipped: [
        {
          rowNumber: 3,
          fullName: 'Doublon Test',
          phone: '770000000',
          errors: [
            {
              code: 'PHONE_ALREADY_EXISTS',
              message: 'Ce numéro de téléphone est déjà associé à un compte.',
            },
          ],
        },
      ],
    };

    const previewSpy = vi
      .spyOn(membersApi, 'previewCsvImport')
      .mockResolvedValueOnce(previewInvalidOnly)
      .mockResolvedValueOnce(previewMixed);
    const confirmSpy = vi.spyOn(membersApi, 'confirmCsvImport').mockResolvedValue(confirmRes);
    const onClose = vi.fn();

    const { rerender } = renderWithQuery(<MembersCsvImportModal onClose={onClose} />);

    // Step 1 only
    const textarea = screen.getByLabelText(/Coller le contenu CSV/i);
    await userEvent.type(textarea, 'nom_complet,telephone\n,123');
    await userEvent.click(screen.getByRole('button', { name: /Analyser et prévisualiser/i }));

    // Step 2 (invalid case: 0 valid rows -> confirm disabled)
    await waitFor(() => {
      expect(screen.getAllByText(/Numéro de téléphone invalide/i).length).toBeGreaterThan(0);
    });
    const disabledConfirmBtn = screen.getByRole('button', {
      name: /Confirmer l’import \(0 membre/i,
    });
    expect(disabledConfirmBtn).toBeDisabled();

    // Go back to Step 1 and paste mixed CSV
    await userEvent.click(screen.getByRole('button', { name: /Modifier le fichier/i }));
    const textarea2 = screen.getByLabelText(/Coller le contenu CSV/i);
    await userEvent.clear(textarea2);
    await userEvent.type(
      textarea2,
      'nom_complet,telephone\nFatou Sarr,771112233\nDoublon Test,770000000',
    );
    await userEvent.click(screen.getByRole('button', { name: /Analyser et prévisualiser/i }));

    // Step 2 (valid case: 1 valid, 1 error)
    await waitFor(() => {
      expect(
        screen.getByText(/Seules les lignes valides seront importées/i),
      ).toBeInTheDocument();
    });
    const confirmBtn = screen.getByRole('button', { name: /Confirmer l’import \(1 membre\)/i });
    expect(confirmBtn).toBeEnabled();
    await userEvent.click(confirmBtn);

    // Step 3: one-time passwords + warning
    await waitFor(() => {
      expect(screen.getAllByText('Tmp-Csv-Secret-99').length).toBeGreaterThan(0);
    });
    expect(screen.getByText(/Affichés une seule fois/i)).toBeInTheDocument();
    expect(
      screen.getByText(/ne seront plus visibles après la fermeture de cet écran/i),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Tout copier/i })).toBeInTheDocument();

    // Close & verify memory purge
    await userEvent.click(
      screen.getByRole('button', { name: /J’ai enregistré les mots de passe — Fermer/i }),
    );
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(screen.queryByText('Tmp-Csv-Secret-99')).not.toBeInTheDocument();

    // Re-mounting modal starts fresh at Step 1 with no residual secret
    const qc = createTestQueryClient();
    rerender(
      <QueryClientProvider client={qc}>
        <MemoryRouter>
          <MembersCsvImportModal onClose={onClose} />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    expect(screen.queryByText('Tmp-Csv-Secret-99')).not.toBeInTheDocument();
    expect(previewSpy).toHaveBeenCalledTimes(2);
    expect(confirmSpy).toHaveBeenCalledTimes(1);
  });

  it('RM-13 & Q5 & UX modals: SassPage distinguishes late active member vs disabled account and opens payment modal on demand', async () => {
    vi.spyOn(sassApi, 'getOverview').mockResolvedValue(sampleSassOverview);
    const paymentSpy = vi.spyOn(sassApi, 'recordPayment').mockResolvedValue({
      payment: {
        id: 'p-1',
        memberId: 'm-2',
        cashEntryId: 'ce-1',
        amount: 2000,
        receiptReference: 'REC-2026-042',
        paidAt: '2026-03-15T00:00:00.000Z',
        status: 'active',
      },
      allocations: [{ month: '2026-03', expectedAmount: 2000, allocatedAmount: 2000 }],
      cashEntry: sampleCashEntries.entries[0],
    });

    renderWithQuery(<SassPage />);

    await waitFor(() => {
      expect(screen.getAllByText('Moussa Diop').length).toBeGreaterThan(0);
    });

    // No permanently mounted modal/dialog initially
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    // Distinction: "En retard de cotisation" vs "Compte désactivé"
    expect(screen.getAllByText(/En retard de cotisation/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Compte désactivé/i).length).toBeGreaterThan(0);

    // Find desktop table rows to assert Encaisser enabled on late active member and disabled on disabled account
    const moussaRow = screen.getByTestId('sass-row-m-2');
    const ibrahimaRow = screen.getByTestId('sass-row-m-3');

    const moussaPayBtn = within(moussaRow).getByRole('button', { name: /Encaisser/i });
    const ibrahimaPayBtn = within(ibrahimaRow).getByRole('button', { name: /Encaisser/i });

    expect(moussaPayBtn).toBeEnabled();
    expect(ibrahimaPayBtn).toBeDisabled();

    // On-demand payment modal opens when clicking Encaisser
    await userEvent.click(moussaPayBtn);
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByLabelText(/Montant \(FCFA\)/i)).toBeInTheDocument();
    expect(within(dialog).getByLabelText(/Référence de reçu/i)).toBeInTheDocument();

    await userEvent.clear(within(dialog).getByLabelText(/Montant \(FCFA\)/i));
    await userEvent.type(within(dialog).getByLabelText(/Montant \(FCFA\)/i), '2000');
    await userEvent.type(within(dialog).getByLabelText(/Référence de reçu/i), 'REC-2026-042');
    await userEvent.click(within(dialog).getByRole('button', { name: /Valider le paiement/i }));

    await waitFor(() => {
      expect(paymentSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          memberId: 'm-2',
          amount: 2000,
          receiptReference: 'REC-2026-042',
        }),
      );
    });
  });

  it('MySpacePage organizes content in 3 tabs keeping Ma fiche & Sécurité active by default and displays Mon Sass and Synthèse caisse', async () => {
    vi.spyOn(membersApi, 'getMe').mockResolvedValue({
      id: 'm-1',
      fullName: 'Aminata Ndiaye',
      phone: '771112233',
      memberNumber: 'DH-001',
      joinedAt: '2026-01-01T00:00:00.000Z',
      status: 'active',
      accountType: 'member',
      roles: [],
    });

    const mySassRes: SassMemberHistoryResponse = {
      member: {
        id: 'm-1',
        fullName: 'Aminata Ndiaye',
        memberNumber: 'DH-001',
        status: 'active',
        joinedAt: '2026-01-01T00:00:00.000Z',
      },
      config: sampleSassOverview.config,
      currentMonth: '2026-03',
      sassStatus: 'up_to_date',
      unpaidDueMonthsCount: 0,
      months: [
        {
          month: '2026-03',
          expectedAmount: 2000,
          paidAmount: 2000,
          remainingAmount: 0,
          status: 'up_to_date',
          exemptionReason: null,
        },
      ],
      payments: [
        {
          id: 'p-cancelled',
          amount: 2000,
          receiptReference: 'REC-ERR-1',
          paidAt: '2026-03-05T10:00:00.000Z',
          status: 'cancelled',
          cancelledAt: '2026-03-06T10:00:00.000Z',
          cancellationReason: 'Reçu en double',
          allocations: [{ month: '2026-03', expectedAmount: 2000, allocatedAmount: 2000 }],
        },
      ],
      exemptions: [],
    };
    vi.spyOn(sassApi, 'getMe').mockResolvedValue(mySassRes);
    vi.spyOn(cashApi, 'getSummary').mockResolvedValue({
      month: '2026-03',
      monthlyTotalIn: 10000,
      monthlyTotalOut: 2000,
      balance: 8000,
    });

    renderWithQuery(<MySpacePage />);

    // Default tab: Ma fiche & Sécurité (Lot 1 compatible)
    await waitFor(() => {
      expect(screen.getByText('Aminata Ndiaye')).toBeInTheDocument();
    });
    expect(screen.getByLabelText('Mot de passe actuel')).toBeInTheDocument();

    // Switch to Mon Sass mensuel
    await userEvent.click(screen.getByRole('tab', { name: /Mon Sass mensuel/i }));
    await waitFor(() => {
      expect(screen.getAllByText('REC-ERR-1').length).toBeGreaterThan(0);
    });
    expect(screen.getAllByText(/Annulé/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Reçu en double/i).length).toBeGreaterThan(0);

    // Switch to Synthèse caisse
    await userEvent.click(screen.getByRole('tab', { name: /Synthèse caisse/i }));
    await waitFor(() => {
      expect(
        screen.getByText(/Totaux globaux uniquement — aucune écriture nominative/i),
      ).toBeInTheDocument();
    });
  });

  it('RM-04 & RM-18: AppShell shows Sass mensuel and Caisse only for finances:manage and never for super admin', () => {
    const { rerender } = render(
      <MemoryRouter>
        <AppShell
          mode="dahira"
          title="Mon espace"
          userName="Membre Simple"
          userBadge="Membre"
          canManageMembers={false}
          canManageFinances={false}
          isDieuwrigne={false}
          onLogout={vi.fn()}
        >
          <div>Contenu</div>
        </AppShell>
      </MemoryRouter>,
    );

    expect(screen.queryByRole('link', { name: /Sass mensuel/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Caisse/i })).not.toBeInTheDocument();

    rerender(
      <MemoryRouter>
        <AppShell
          mode="dahira"
          title="Sass mensuel"
          userName="Trésorier"
          userBadge="Délégué"
          canManageMembers={false}
          canManageFinances={true}
          isDieuwrigne={false}
          onLogout={vi.fn()}
        >
          <div>Contenu</div>
        </AppShell>
      </MemoryRouter>,
    );

    expect(screen.getAllByRole('link', { name: /Sass mensuel/i }).length).toBeGreaterThan(0);
    expect(screen.getAllByRole('link', { name: /Caisse/i }).length).toBeGreaterThan(0);

    // Super admin never sees financial links even if prop were passed
    rerender(
      <MemoryRouter>
        <AppShell
          mode="super_admin"
          title="Gestion des dahiras"
          userName="Super Admin"
          userBadge="Super admin"
          canManageFinances={true}
          onLogout={vi.fn()}
        >
          <div>Contenu</div>
        </AppShell>
      </MemoryRouter>,
    );

    expect(screen.queryByRole('link', { name: /Sass mensuel/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Caisse/i })).not.toBeInTheDocument();
  });

  it('L2-01 & L2-03: SassPage opens Config and Exemption modals on demand with accessible labels', async () => {
    vi.spyOn(sassApi, 'getOverview').mockResolvedValue(sampleSassOverview);
    const updateConfigSpy = vi.spyOn(sassApi, 'updateConfig').mockResolvedValue({
      ...sampleSassOverview.config!,
      monthlyAmount: 3000,
      nextMonthAmount: 3000,
      nextEffectiveFromMonth: '2026-04',
    });
    const exemptSpy = vi.spyOn(sassApi, 'createExemptions').mockResolvedValue([
      {
        id: 'ex-1',
        memberId: 'm-2',
        month: '2026-03',
        reason: 'Soutien social',
        createdByAccountId: 'acc-1',
        createdAt: '2026-03-10T00:00:00.000Z',
      },
    ]);

    renderWithQuery(<SassPage />);

    await waitFor(() => {
      expect(screen.getAllByText('Moussa Diop').length).toBeGreaterThan(0);
    });

    // Open Config modal on demand
    await userEvent.click(screen.getByRole('button', { name: /Configurer le Sass/i }));
    const configDialog = screen.getByRole('dialog');
    const amountInput = within(configDialog).getByLabelText(/Montant mensuel \(FCFA\)/i);
    await userEvent.clear(amountInput);
    await userEvent.type(amountInput, '3000');
    await userEvent.click(within(configDialog).getByRole('button', { name: /Enregistrer/i }));

    await waitFor(() => {
      expect(updateConfigSpy).toHaveBeenCalledWith({
        monthlyAmount: 3000,
        dueDay: 10,
        lateThresholdMonths: 2,
      });
    });

    // Open Exemption modal on demand from Moussa's row
    const moussaRow = screen.getByTestId('sass-row-m-2');
    await userEvent.click(within(moussaRow).getByRole('button', { name: /Exonérer/i }));
    const exDialog = screen.getByRole('dialog');
    const reasonField = within(exDialog).getByLabelText(/Motif \(facultatif\)/i);
    await userEvent.type(reasonField, 'Soutien social');
    await userEvent.click(
      within(exDialog).getByRole('button', { name: /Confirmer l’exonération/i }),
    );

    await waitFor(() => {
      expect(exemptSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          memberId: 'm-2',
          reason: 'Soutien social',
        }),
      );
    });
  });

  it('MembersPage exposes Importer CSV button opening MembersCsvImportModal on demand', async () => {
    vi.spyOn(membersApi, 'list').mockResolvedValue([]);

    renderWithQuery(<MembersPage isDieuwrigne={false} />);

    const importBtn = screen.getByRole('button', { name: /Importer CSV/i });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    await userEvent.click(importBtn);
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText(/Importer des membres \(CSV\)/i)).toBeInTheDocument();
  });

  it('M1: membersApi passes 60s timeout on previewCsvImport/confirmCsvImport and modal rejects files > 256 Ko before upload', async () => {
    const postSpy = vi.spyOn(httpClient, 'post').mockResolvedValue({ data: {} });

    await membersApi.previewCsvImport('nom_complet,telephone\nA,771234567');
    await membersApi.confirmCsvImport('nom_complet,telephone\nA,771234567');

    expect(postSpy).toHaveBeenNthCalledWith(
      1,
      '/members/import/preview',
      { csvContent: 'nom_complet,telephone\nA,771234567' },
      { timeout: 60_000 },
    );
    expect(postSpy).toHaveBeenNthCalledWith(
      2,
      '/members/import/confirm',
      { csvContent: 'nom_complet,telephone\nA,771234567' },
      { timeout: 60_000 },
    );

    const previewApiSpy = vi.spyOn(membersApi, 'previewCsvImport');
    renderWithQuery(<MembersCsvImportModal onClose={vi.fn()} />);

    const fileInput = screen.getByLabelText(/Choisir un fichier CSV/i);
    const oversizedBytes = new Uint8Array(256 * 1024 + 10).fill(65);
    const bigFile = new File([oversizedBytes], 'trop-gros.csv', { type: 'text/csv' });

    await userEvent.upload(fileInput, bigFile);

    await waitFor(() => {
      expect(screen.getByText(/256 Ko/i)).toBeInTheDocument();
    });
    expect(previewApiSpy).not.toHaveBeenCalled();
  });

  it('M2: SassPage keeps exempt/up_to_date month badge when member has arrears on other months and displays discreet arrears subtext', async () => {
    const currentMonth = getCurrentYearMonth();
    const overviewWithArrears: SassOverviewResponse = {
      ...sampleSassOverview,
      month: currentMonth,
      members: [
        {
          memberId: 'm-exempt-arrears',
          fullName: 'Awa Exoneree',
          memberNumber: 'DH-010',
          memberStatus: 'active',
          monthStatus: 'exempt',
          sassStatus: 'late',
          expectedAmount: 0,
          paidAmount: 0,
          remainingAmount: 0,
          unpaidDueMonthsCount: 3,
          exemptionId: 'ex-10',
          exemptionReason: 'Soutien social',
        },
        {
          memberId: 'm-uptodate-arrears',
          fullName: 'Modou A Jour Mois',
          memberNumber: 'DH-011',
          memberStatus: 'active',
          monthStatus: 'up_to_date',
          sassStatus: 'late',
          expectedAmount: 2000,
          paidAmount: 2000,
          remainingAmount: 0,
          unpaidDueMonthsCount: 2,
          exemptionId: null,
          exemptionReason: null,
        },
        {
          memberId: 'm-pending-late',
          fullName: 'Cheikh En Retard Global',
          memberNumber: 'DH-012',
          memberStatus: 'active',
          monthStatus: 'pending',
          sassStatus: 'late',
          expectedAmount: 2000,
          paidAmount: 0,
          remainingAmount: 2000,
          unpaidDueMonthsCount: 2,
          exemptionId: null,
          exemptionReason: null,
        },
      ],
    };

    vi.spyOn(sassApi, 'getOverview').mockResolvedValue(overviewWithArrears);

    renderWithQuery(<SassPage />);

    await waitFor(() => {
      expect(screen.getByTestId('sass-row-m-exempt-arrears')).toBeInTheDocument();
    });

    const exemptRow = screen.getByTestId('sass-row-m-exempt-arrears');
    expect(within(exemptRow).getByText('Exonéré')).toBeInTheDocument();
    expect(within(exemptRow).queryByText(/En retard de cotisation/i)).not.toBeInTheDocument();
    expect(within(exemptRow).getByText(/3 mois d’arriérés/i)).toBeInTheDocument();

    const upToDateRow = screen.getByTestId('sass-row-m-uptodate-arrears');
    expect(within(upToDateRow).getByText('À jour')).toBeInTheDocument();
    expect(within(upToDateRow).queryByText(/En retard de cotisation/i)).not.toBeInTheDocument();
    expect(within(upToDateRow).getByText(/2 mois d’arriérés/i)).toBeInTheDocument();

    const pendingLateRow = screen.getByTestId('sass-row-m-pending-late');
    expect(within(pendingLateRow).getByText(/En retard de cotisation/i)).toBeInTheDocument();
  });

  it('ANO-QA-01: Member mutations (create, update, status, CSV confirm) invalidate SASS_QUERY_KEY alongside MEMBERS_QUERY_KEY', async () => {
    const qc = createTestQueryClient();
    const invalidateSpy = vi.spyOn(qc, 'invalidateQueries');

    const fakeMember = {
      id: 'm-1',
      fullName: 'Membre Cache',
      phone: '771112233',
      memberNumber: 'DH-001',
      joinedAt: '2026-01-01T00:00:00.000Z',
      status: 'active' as const,
      accountType: 'member' as const,
      roles: [],
    };
    vi.spyOn(membersApi, 'create').mockResolvedValue({
      member: fakeMember,
      temporaryPassword: 'TempPassword123!',
    });
    vi.spyOn(membersApi, 'update').mockResolvedValue(fakeMember);
    vi.spyOn(membersApi, 'updateStatus').mockResolvedValue({
      ...fakeMember,
      status: 'disabled',
    });

    function MutationsHarness() {
      const createMut = useCreateMember();
      const updateMut = useUpdateMember();
      const statusMut = useUpdateMemberStatus();
      return (
        <div>
          <button
            type="button"
            onClick={() =>
              void createMut.mutateAsync({ fullName: 'Membre Cache', phone: '771112233' })
            }
          >
            TriggerCreate
          </button>
          <button
            type="button"
            onClick={() =>
              void updateMut.mutateAsync({ memberId: 'm-1', payload: { fullName: 'Updated' } })
            }
          >
            TriggerUpdate
          </button>
          <button
            type="button"
            onClick={() => void statusMut.mutateAsync({ memberId: 'm-1', status: 'disabled' })}
          >
            TriggerStatus
          </button>
        </div>
      );
    }

    render(
      <QueryClientProvider client={qc}>
        <MemoryRouter>
          <MutationsHarness />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    await userEvent.click(screen.getByRole('button', { name: 'TriggerCreate' }));
    await waitFor(() => {
      expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: SASS_QUERY_KEY });
    });

    invalidateSpy.mockClear();
    await userEvent.click(screen.getByRole('button', { name: 'TriggerUpdate' }));
    await waitFor(() => {
      expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: SASS_QUERY_KEY });
    });

    invalidateSpy.mockClear();
    await userEvent.click(screen.getByRole('button', { name: 'TriggerStatus' }));
    await waitFor(() => {
      expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: SASS_QUERY_KEY });
    });

    // Also verify CSV confirm invalidates SASS_QUERY_KEY
    invalidateSpy.mockClear();
    vi.spyOn(membersApi, 'previewCsvImport').mockResolvedValue({
      summary: { totalRows: 1, validCount: 1, errorCount: 0 },
      rows: [
        {
          rowNumber: 2,
          fullName: 'Fatou Cache',
          phone: '771112244',
          normalizedPhone: '771112244',
          joinedAt: null,
          status: 'valid',
          errors: [],
        },
      ],
    });
    vi.spyOn(membersApi, 'confirmCsvImport').mockResolvedValue({
      summary: { totalRows: 1, createdCount: 1, skippedCount: 0 },
      created: [
        {
          rowNumber: 2,
          member: { ...fakeMember, id: 'm-csv-1', fullName: 'Fatou Cache', phone: '771112244' },
          temporaryPassword: 'CsvTempPassword123!',
        },
      ],
      skipped: [],
    });

    render(
      <QueryClientProvider client={qc}>
        <MemoryRouter>
          <MembersCsvImportModal onClose={vi.fn()} />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    await userEvent.type(
      screen.getByLabelText(/Coller le contenu CSV/i),
      'nom_complet,telephone\nFatou Cache,771112244',
    );
    await userEvent.click(screen.getByRole('button', { name: /Analyser et prévisualiser/i }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Confirmer l’import \(1 membre\)/i })).toBeEnabled();
    });
    await userEvent.click(screen.getByRole('button', { name: /Confirmer l’import \(1 membre\)/i }));

    await waitFor(() => {
      expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: SASS_QUERY_KEY });
    });
  });
});
