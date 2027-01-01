import { afterEach, describe, expect, it, vi } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AlertsBellPopover } from '../features/dashboard/AlertsBellPopover';
import {
  dashboardApi,
  type DashboardAlert,
  type DashboardPayload,
} from '../features/dashboard/dashboardApi';
import { DashboardPage } from '../features/dashboard/DashboardPage';
import { buildWhatsAppShareUrl } from '../features/dashboard/whatsapp';

function renderWithProviders(ui: React.ReactElement) {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>{ui}</MemoryRouter>
    </QueryClientProvider>,
  );
}

const sassAlert: DashboardAlert = {
  id: 'sass_late:2027-02',
  type: 'sass_late',
  severity: 'warning',
  title: 'Retards de cotisation Sass',
  message: '2 membres en retard de Sass (2027-02).',
  actionPath: '/sass',
  count: 2,
};

const collectionAlert: DashboardAlert = {
  id: 'collection_due_soon:col-1',
  type: 'collection_due_soon',
  severity: 'warning',
  title: 'Collecte à échéance proche : Collecte Gamou',
  message: 'La collecte « Collecte Gamou » arrive à échéance dans les 7 prochains jours.',
  actionPath: '/collections',
  entityId: 'col-1',
  dueDate: '2027-02-18T00:00:00.000Z',
};

const eventAlert: DashboardAlert = {
  id: 'upcoming_event:ev-1',
  type: 'upcoming_event',
  severity: 'info',
  title: 'Événement proche : Veillée Xassida',
  message: 'Veillée Xassida prévu prochainement (Mosquée centrale).',
  actionPath: '/events',
  entityId: 'ev-1',
  startsAt: '2027-02-17T20:00:00.000Z',
};

const dieuwrigneDashboardFixture: DashboardPayload = {
  generatedAt: '2027-02-14T10:00:00.000Z',
  dahira: {
    id: 'dah-1',
    name: 'Dahira Touba Plateau',
    city: 'Dakar',
    hasLogo: false,
    logoUpdatedAt: null,
  },
  members: { activeCount: 5, disabledCount: 1, totalCount: 6 },
  finances: {
    cashBalance: 45000,
    currentMonth: '2027-02',
    sassConfigured: true,
    sassPaymentRatePercent: 60,
    sassPaidMembersCount: 3,
    sassExpectedMembersCount: 5,
    sassLateMembersCount: 2,
    openCollectionsCount: 2,
  },
  events: {
    nextEvent: {
      id: 'ev-1',
      title: 'Veillée Xassida',
      type: 'xassida',
      startsAt: '2027-02-17T20:00:00.000Z',
      endsAt: '2027-02-17T23:00:00.000Z',
      location: 'Mosquée centrale',
    },
    upcomingThisMonthCount: 3,
    upcomingNext7DaysCount: 1,
  },
  alertsCount: 3,
  alerts: [sassAlert, collectionAlert, eventAlert],
};

afterEach(() => {
  vi.restoreAllMocks();
});

describe('Frontend TDD — Lot 4 C1 : Tableau de bord, Alertes & WhatsApp', () => {
  it('L4-07: buildWhatsAppShareUrl builds pure client https://wa.me/?text=... links without secrets', () => {
    const url = buildWhatsAppShareUrl(eventAlert, 'Dahira Touba Plateau');
    expect(url.startsWith('https://wa.me/?text=')).toBe(true);
    const decoded = decodeURIComponent(url.replace('https://wa.me/?text=', ''));
    expect(decoded).toContain('Dahira Touba Plateau');
    expect(decoded).toContain('Veillée Xassida');
    expect(decoded.toLowerCase()).not.toContain('password');
    expect(decoded.toLowerCase()).not.toContain('token');
    expect(decoded.toLowerCase()).not.toContain('secret');

    const colUrl = buildWhatsAppShareUrl(collectionAlert, 'Dahira Touba Plateau');
    expect(colUrl.startsWith('https://wa.me/?text=')).toBe(true);
    expect(decodeURIComponent(colUrl)).toContain('Collecte Gamou');
  });

  it('L4-06 & L4-07: renders full Dieuwrigne dashboard (Membres, Finances, Agenda, Alertes + WhatsApp)', async () => {
    vi.spyOn(dashboardApi, 'get').mockResolvedValue(dieuwrigneDashboardFixture);

    renderWithProviders(<DashboardPage />);

    await waitFor(() => {
      expect(screen.getByText('Dahira Touba Plateau')).toBeInTheDocument();
    });

    // Membres block
    expect(screen.getByText(/Membres actifs/i)).toBeInTheDocument();
    expect(screen.getByText('5')).toBeInTheDocument();
    expect(screen.getByText(/1 désactivé/i)).toBeInTheDocument();

    // Finances block
    expect(screen.getByText(/Solde de caisse/i)).toBeInTheDocument();
    expect(screen.getByText(/45[\s\u202f]000 FCFA/)).toBeInTheDocument();
    expect(screen.getByText(/60\s*%/)).toBeInTheDocument();
    expect(screen.getByText(/2 collecte\(s\) ouverte\(s\)/i)).toBeInTheDocument();

    // Next event block
    expect(screen.getByText(/Prochain événement/i)).toBeInTheDocument();
    expect(screen.getAllByText(/Veillée Xassida/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Mosquée centrale/i).length).toBeGreaterThan(0);

    // Alerts + WhatsApp share links
    expect(screen.getByText('Retards de cotisation Sass')).toBeInTheDocument();
    expect(screen.getByText(/Collecte à échéance proche/i)).toBeInTheDocument();
    const waLinks = screen.getAllByRole('link', { name: /WhatsApp/i });
    expect(waLinks.length).toBe(3);
    for (const link of waLinks) {
      expect(link.getAttribute('href')).toMatch(/^https:\/\/wa\.me\/\?text=/);
      expect(link).toHaveAttribute('target', '_blank');
      expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    }
  });

  it('L4-06 & RM-24: renders Secrétaire dashboard with zero Finances block or finance alerts', async () => {
    const secretaryPayload: DashboardPayload = {
      generatedAt: dieuwrigneDashboardFixture.generatedAt,
      dahira: dieuwrigneDashboardFixture.dahira,
      members: dieuwrigneDashboardFixture.members,
      events: dieuwrigneDashboardFixture.events,
      alertsCount: 1,
      alerts: [eventAlert],
    };
    vi.spyOn(dashboardApi, 'get').mockResolvedValue(secretaryPayload);

    renderWithProviders(<DashboardPage />);

    await waitFor(() => {
      expect(screen.getByText(/Membres actifs/i)).toBeInTheDocument();
    });
    expect(screen.getByText(/Prochain événement/i)).toBeInTheDocument();
    expect(screen.queryByText(/Solde de caisse/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/FCFA/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Retards de cotisation Sass/i)).not.toBeInTheDocument();
  });

  it('L4-06 & RM-24: renders Trésorier dashboard with zero Membres block', async () => {
    const treasurerPayload: DashboardPayload = {
      generatedAt: dieuwrigneDashboardFixture.generatedAt,
      dahira: dieuwrigneDashboardFixture.dahira,
      finances: dieuwrigneDashboardFixture.finances,
      events: dieuwrigneDashboardFixture.events,
      alertsCount: 2,
      alerts: [sassAlert, eventAlert],
    };
    vi.spyOn(dashboardApi, 'get').mockResolvedValue(treasurerPayload);

    renderWithProviders(<DashboardPage />);

    await waitFor(() => {
      expect(screen.getByText(/Solde de caisse/i)).toBeInTheDocument();
    });
    expect(screen.getByText(/Prochain événement/i)).toBeInTheDocument();
    expect(screen.queryByText(/Membres actifs/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/désactivé/i)).not.toBeInTheDocument();
  });

  it('L4-07: AlertsBellPopover shows counter badge and opens lightweight popover on demand', async () => {
    vi.spyOn(dashboardApi, 'get').mockResolvedValue({
      ...dieuwrigneDashboardFixture,
      alertsCount: 2,
      alerts: [sassAlert, eventAlert],
    });

    renderWithProviders(<AlertsBellPopover />);

    const bellBtn = await screen.findByRole('button', { name: /Alertes/i });
    await waitFor(() => {
      expect(within(bellBtn).getByText('2')).toBeInTheDocument();
    });
    expect(screen.queryByRole('dialog', { name: /Alertes/i })).not.toBeInTheDocument();

    await userEvent.click(bellBtn);
    const popover = screen.getByRole('dialog', { name: /Alertes/i });
    expect(within(popover).getByText('Retards de cotisation Sass')).toBeInTheDocument();
    expect(within(popover).getByText(/Événement proche : Veillée Xassida/i)).toBeInTheDocument();

    const waLinks = within(popover).getAllByRole('link', { name: /WhatsApp/i });
    expect(waLinks.length).toBe(2);
    expect(waLinks[0]).toHaveAttribute('rel', 'noopener noreferrer');

    await userEvent.click(within(popover).getByRole('button', { name: /Fermer/i }));
    expect(screen.queryByRole('dialog', { name: /Alertes/i })).not.toBeInTheDocument();
  });
});
