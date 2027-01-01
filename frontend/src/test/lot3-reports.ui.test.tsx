import { afterEach, describe, expect, it, vi } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ApiError, httpClient } from '../api/httpClient';
import { AppShell } from '../components/AppShell';
import { MonthlyReportPage } from '../features/reports/MonthlyReportPage';
import {
  downloadMonthlyReportCsv,
  reportsApi,
  type MonthlyFinancialReport,
} from '../features/reports/reportsApi';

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

const fullReportFixture: MonthlyFinancialReport = {
  month: '2026-06',
  generatedAt: '2026-06-30T18:00:00.000Z',
  dahira: { name: 'Dahira Touba', city: 'Dakar' },
  openingBalance: 10000,
  entriesByType: {
    sassMonthly: 4000,
    collection: 5000,
    diayante: 6000,
    manualIn: 2000,
  },
  totalIn: 17000,
  expensesByCategory: [
    { category: 'utilities', label: 'Eau / Électricité', amount: 0, count: 0 },
    { category: 'rent', label: 'Loyer / Local', amount: 0, count: 0 },
    { category: 'event_logistics', label: 'Organisation & logistique', amount: 3000, count: 1 },
    { category: 'social_aid', label: 'Aide sociale', amount: 0, count: 0 },
    { category: 'supplies', label: 'Fournitures & matériel', amount: 0, count: 0 },
    { category: 'transport', label: 'Transport', amount: 0, count: 0 },
    { category: 'other', label: 'Autre', amount: 0, count: 0 },
  ],
  totalOut: 3000,
  cancellations: {
    count: 1,
    totalReversedIn: 1000,
    totalReversedOut: 0,
    netImpact: -1000,
    items: [
      {
        id: 'rev-1',
        occurredAt: '2026-06-15T10:00:00.000Z',
        receiptReference: 'ANN-REC-001',
        reversedEntryId: 'ce-orig-1',
        reversedEntryType: 'collection',
        reversedReceiptReference: 'REC-001',
        reversedLabel: 'Collecte Magal',
        direction: 'out',
        amount: 1000,
        reason: 'Doublon de saisie',
        createdByName: 'Trésorier Fall',
      },
    ],
  },
  netVariation: 13000,
  closingBalance: 23000,
};

const emptyMonthReportFixture: MonthlyFinancialReport = {
  month: '2026-05',
  generatedAt: '2026-06-30T18:00:00.000Z',
  dahira: { name: 'Dahira Touba', city: 'Dakar' },
  openingBalance: 10000,
  entriesByType: { sassMonthly: 0, collection: 0, diayante: 0, manualIn: 0 },
  totalIn: 0,
  expensesByCategory: [
    { category: 'utilities', label: 'Eau / Électricité', amount: 0, count: 0 },
    { category: 'rent', label: 'Loyer / Local', amount: 0, count: 0 },
    { category: 'event_logistics', label: 'Organisation & logistique', amount: 0, count: 0 },
    { category: 'social_aid', label: 'Aide sociale', amount: 0, count: 0 },
    { category: 'supplies', label: 'Fournitures & matériel', amount: 0, count: 0 },
    { category: 'transport', label: 'Transport', amount: 0, count: 0 },
    { category: 'other', label: 'Autre', amount: 0, count: 0 },
  ],
  totalOut: 0,
  cancellations: {
    count: 0,
    totalReversedIn: 0,
    totalReversedOut: 0,
    netImpact: 0,
    items: [],
  },
  netVariation: 0,
  closingBalance: 10000,
};

afterEach(() => {
  vi.restoreAllMocks();
});

describe('Frontend TDD — Lot 3 C2 : Rapports financiers mensuels & navigation', () => {
  it('L3-10: renders complete monthly report (opening, entries by type, expenses, cancellations, net variation, closing)', async () => {
    vi.spyOn(reportsApi, 'fetchMonthlyReport').mockResolvedValue(fullReportFixture);

    renderWithQuery(<MonthlyReportPage initialMonth="2026-06" />);

    await waitFor(() => {
      expect(screen.getByText(/Dahira Touba/i)).toBeInTheDocument();
    });

    expect(screen.getByText(/Dakar/i)).toBeInTheDocument();
    expect(screen.getAllByText(/10[\s\u202f]000 FCFA/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/17[\s\u202f]000 FCFA/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/3[\s\u202f]000 FCFA/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/13[\s\u202f]000 FCFA/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/23[\s\u202f]000 FCFA/).length).toBeGreaterThan(0);

    // Entries breakdown
    expect(screen.getByText(/Sass mensuel/i)).toBeInTheDocument();
    expect(screen.getByText(/Collectes/i)).toBeInTheDocument();
    expect(screen.getByText(/Diayante/i)).toBeInTheDocument();
    expect(screen.getByText(/Autres entrées manuelles/i)).toBeInTheDocument();

    // Expenses by category
    expect(screen.getByText(/Organisation & logistique/i)).toBeInTheDocument();

    // Cancellations section
    expect(screen.getByText(/Doublon de saisie/i)).toBeInTheDocument();
    expect(screen.getByText(/ANN-REC-001/i)).toBeInTheDocument();
  });

  it('L3-10: changing month fetches the newly selected period and renders empty-month state', async () => {
    const fetchSpy = vi
      .spyOn(reportsApi, 'fetchMonthlyReport')
      .mockResolvedValueOnce(fullReportFixture)
      .mockResolvedValueOnce(emptyMonthReportFixture);

    renderWithQuery(<MonthlyReportPage initialMonth="2026-06" />);

    await waitFor(() => {
      expect(screen.getByText(/Doublon de saisie/i)).toBeInTheDocument();
    });

    const monthInput = screen.getByLabelText(/Mois du rapport/i);
    fireEvent.change(monthInput, { target: { value: '2026-05' } });

    await waitFor(() => {
      expect(fetchSpy).toHaveBeenCalledWith('2026-05', expect.any(AbortSignal));
      expect(screen.getByText(/Aucun mouvement financier enregistré sur ce mois/i)).toBeInTheDocument();
    });
  });

  it('L3-10 & L3-11: print button calls window.print and CSV export calls GET /cash/reports/monthly/export with blob', async () => {
    vi.spyOn(reportsApi, 'fetchMonthlyReport').mockResolvedValue(fullReportFixture);
    const printSpy = vi.spyOn(window, 'print').mockImplementation(() => {});
    const exportSpy = vi.spyOn(reportsApi, 'downloadMonthlyReportCsv').mockResolvedValue(undefined);

    renderWithQuery(<MonthlyReportPage initialMonth="2026-06" />);

    await waitFor(() => {
      expect(screen.getByText(/Dahira Touba/i)).toBeInTheDocument();
    });

    await userEvent.click(screen.getByRole('button', { name: /Imprimer \/ PDF/i }));
    expect(printSpy).toHaveBeenCalledTimes(1);

    await userEvent.click(screen.getByRole('button', { name: /Exporter CSV/i }));
    await waitFor(() => {
      expect(exportSpy).toHaveBeenCalledWith('2026-06');
    });
  });

  it('L3-11: downloadMonthlyReportCsv calls GET /cash/reports/monthly/export with responseType blob', async () => {
    const csvBlob = new Blob(['\uFEFFRapport;2026-06\r\n'], { type: 'text/csv;charset=utf-8' });
    const getSpy = vi.spyOn(httpClient, 'get').mockResolvedValue({
      data: csvBlob,
      headers: { 'content-disposition': 'attachment; filename="rapport-financier-2026-06.csv"' },
    });
    const originalCreateUrl = URL.createObjectURL;
    const originalRevokeUrl = URL.revokeObjectURL;
    const createUrlSpy = vi.fn(() => 'blob:mock-report');
    const revokeUrlSpy = vi.fn();
    URL.createObjectURL = createUrlSpy;
    URL.revokeObjectURL = revokeUrlSpy;
    const clickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => {});

    try {
      await downloadMonthlyReportCsv('2026-06');

      expect(getSpy).toHaveBeenCalledWith('/cash/reports/monthly/export', {
        params: { month: '2026-06' },
        responseType: 'blob',
      });
      expect(createUrlSpy).toHaveBeenCalledWith(csvBlob);
      expect(clickSpy).toHaveBeenCalledTimes(1);
      expect(revokeUrlSpy).toHaveBeenCalledWith('blob:mock-report');
    } finally {
      URL.createObjectURL = originalCreateUrl;
      URL.revokeObjectURL = originalRevokeUrl;
    }
  });

  it('L3-10 invalid case: displays server error message when report fetch fails', async () => {
    vi.spyOn(reportsApi, 'fetchMonthlyReport').mockRejectedValue(
      new ApiError(403, 'FORBIDDEN', 'Accès réservé à la gestion financière.'),
    );

    renderWithQuery(<MonthlyReportPage initialMonth="2026-06" />);

    await waitFor(() => {
      expect(screen.getByText(/Accès réservé à la gestion financière/i)).toBeInTheDocument();
    });
  });

  it('RM-04 & RM-18: AppShell shows Collectes, Diayante and Rapports only for finances:manage and adds print:hidden', () => {
    const { container, rerender } = render(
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

    expect(screen.queryByRole('link', { name: /Collectes/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Diayante/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Rapports/i })).not.toBeInTheDocument();

    rerender(
      <MemoryRouter>
        <AppShell
          mode="dahira"
          title="Rapports"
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

    expect(screen.getAllByRole('link', { name: /Collectes/i }).length).toBeGreaterThan(0);
    expect(screen.getAllByRole('link', { name: /Diayante/i }).length).toBeGreaterThan(0);
    expect(screen.getAllByRole('link', { name: /Rapports/i }).length).toBeGreaterThan(0);

    // Navigation chrome hidden in print mode
    expect(container.querySelector('aside')?.className).toContain('print:hidden');
    expect(container.querySelector('header')?.className).toContain('print:hidden');
    expect(screen.getByLabelText('Navigation mobile').className).toContain('print:hidden');

    // Super admin never sees financial links
    rerender(
      <MemoryRouter>
        <AppShell
          mode="super_admin"
          title="Dahiras"
          userName="Super Admin"
          userBadge="Super admin"
          canManageFinances={true}
          onLogout={vi.fn()}
        >
          <div>Contenu</div>
        </AppShell>
      </MemoryRouter>,
    );

    expect(screen.queryByRole('link', { name: /Collectes/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Diayante/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Rapports/i })).not.toBeInTheDocument();
  });
});
