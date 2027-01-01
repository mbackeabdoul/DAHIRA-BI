import { afterEach, describe, expect, it, vi } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { authApi } from '../api/auth.api';
import { AuthProvider } from '../context/AuthContext';
import { AuthPage } from '../features/auth/pages/AuthPage';
import {
  collectionsApi,
  type CollectionSummaryDto,
  type MemberCollectionItemDto,
} from '../features/collections/collectionsApi';
import { CollectionsPage } from '../features/collections/CollectionsPage';
import { MyCollectionsTab } from '../features/member-space/components/MyCollectionsTab';
import { openCollectionFixture } from './lot3Fixtures';

function renderAuthFlow(initialTab: 'login' | 'register' = 'login') {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={[initialTab === 'login' ? '/login' : '/register']}>
        <AuthProvider>
          <Routes>
            <Route path="/login" element={<AuthPage initialTab="login" />} />
            <Route path="/register" element={<AuthPage initialTab="register" />} />
            <Route path="/dashboard" element={<div>PAGE_DASHBOARD</div>} />
            <Route path="/my-space" element={<div>PAGE_MY_SPACE</div>} />
            <Route path="/members" element={<div>PAGE_MEMBERS</div>} />
          </Routes>
        </AuthProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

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

describe('Frontend TDD — Lot 4 Review Fixes (#1 AuthPage Q6 & #7 Linked Event Cancelled Badge)', () => {
  it('Q6: AuthPage redirects Dieuwrigne, Trésorier and Secrétaire to /dashboard and simple Member to /my-space after login', async () => {
    const cases: Array<{
      label: string;
      accountType: 'dieuwrigne' | 'member';
      permissions: string[];
      expectedPage: string;
    }> = [
      { label: 'Dieuwrigne', accountType: 'dieuwrigne', permissions: ['members:manage'], expectedPage: 'PAGE_DASHBOARD' },
      { label: 'Trésorier', accountType: 'member', permissions: ['finances:manage'], expectedPage: 'PAGE_DASHBOARD' },
      { label: 'Secrétaire', accountType: 'member', permissions: ['members:manage'], expectedPage: 'PAGE_DASHBOARD' },
      { label: 'Membre simple', accountType: 'member', permissions: [], expectedPage: 'PAGE_MY_SPACE' },
    ];

    for (const c of cases) {
      const payload = {
        account: {
          id: 'acc-1',
          accountType: c.accountType,
          fullName: c.label,
          phone: '771112233',
          mustChangePassword: false,
        },
        dahira: { id: 'dah-1', name: 'Dahira Test', city: 'Dakar', status: 'active' as const },
        memberId: 'm-1',
        permissions: c.permissions,
      };
      vi.spyOn(authApi, 'getMe')
        .mockRejectedValueOnce(new Error('unauth'))
        .mockResolvedValueOnce(payload);
      vi.spyOn(authApi, 'loginDahira').mockResolvedValueOnce(payload);

      const { unmount } = renderAuthFlow('login');
      await userEvent.type(screen.getByLabelText('Numéro de téléphone'), '771112233');
      await userEvent.type(screen.getByLabelText('Mot de passe'), 'Secret1234!');
      await userEvent.click(screen.getByRole('button', { name: /Se connecter/i }));

      await waitFor(() => {
        expect(screen.getByText(c.expectedPage)).toBeInTheDocument();
      });
      unmount();
      vi.restoreAllMocks();
    }
  });

  it('Q6: AuthPage redirects to /dashboard immediately after dahira registration', async () => {
    const payload = {
      account: {
        id: 'acc-chef',
        accountType: 'dieuwrigne' as const,
        fullName: 'Serigne Modou',
        phone: '771234567',
        mustChangePassword: false,
      },
      dahira: { id: 'dah-1', name: 'Dahira Touba', city: 'Dakar', status: 'active' as const },
      memberId: 'm-chef',
      permissions: ['members:manage', 'finances:manage', 'events:manage', 'lessons:manage'],
    };
    vi.spyOn(authApi, 'getMe')
      .mockRejectedValueOnce(new Error('unauth'))
      .mockResolvedValueOnce(payload);
    vi.spyOn(authApi, 'registerDahira').mockResolvedValueOnce({
      dahira: payload.dahira,
      account: payload.account,
    });

    renderAuthFlow('register');
    await userEvent.type(screen.getByLabelText('Nom de la dahira'), 'Dahira Touba');
    await userEvent.type(screen.getByLabelText('Ville'), 'Dakar');
    await userEvent.type(screen.getByLabelText('Nom complet du Dieuwrigne'), 'Serigne Modou');
    await userEvent.type(screen.getByLabelText('Numéro de téléphone'), '771234567');
    await userEvent.type(screen.getByLabelText('Mot de passe (8 caractères minimum)'), 'Secret1234!');
    await userEvent.click(screen.getByRole('button', { name: /Créer ma dahira/i }));

    await waitFor(() => {
      expect(screen.getByText('PAGE_DASHBOARD')).toBeInTheDocument();
    });
  });

  it('L4-05: CollectionsPage displays linked event title and "Événement annulé" badge when linked event is cancelled', async () => {
    const listFixture: CollectionSummaryDto[] = [
      {
        ...openCollectionFixture,
        id: 'col-sched',
        name: 'Collecte Gamou',
        event: {
          id: 'ev-1',
          title: 'Grand Gamou annuel',
          type: 'gamou',
          status: 'scheduled',
          startsAt: '2027-02-15T18:00:00.000Z',
        },
      },
      {
        ...openCollectionFixture,
        id: 'col-canc',
        name: 'Collecte Ziar',
        event: {
          id: 'ev-2',
          title: 'Ziar Touba',
          type: 'ziar',
          status: 'cancelled',
          startsAt: '2027-02-22T08:00:00.000Z',
        },
      },
    ];
    vi.spyOn(collectionsApi, 'list').mockResolvedValue(listFixture);

    renderWithQuery(<CollectionsPage />);

    await waitFor(() => {
      expect(screen.getAllByText('Grand Gamou annuel').length).toBeGreaterThan(0);
    });
    expect(screen.getAllByText('Ziar Touba').length).toBeGreaterThan(0);
    // Desktop + mobile view both render badge for cancelled event only
    const cancelledBadges = screen.getAllByText('Événement annulé');
    expect(cancelledBadges.length).toBeGreaterThan(0);
    expect(screen.getAllByRole('link', { name: /Ziar Touba/i })[0]).toHaveAttribute('href', '/events');
  });

  it('L4-05: MyCollectionsTab displays linked event title and "Événement annulé" badge for cancelled events only', async () => {
    const myCols: MemberCollectionItemDto[] = [
      {
        id: 'col-1',
        name: 'Collecte Gamou',
        description: null,
        dueDate: null,
        isMandatory: true,
        status: 'open',
        amountPerMember: 5000,
        myPaidAmount: 5000,
        myRemainingAmount: 0,
        myStatus: 'paid',
        event: {
          id: 'ev-1',
          title: 'Grand Gamou annuel',
          type: 'gamou',
          status: 'scheduled',
          startsAt: '2027-02-15T18:00:00.000Z',
        },
        payments: [],
      },
      {
        id: 'col-2',
        name: 'Collecte Ziar',
        description: null,
        dueDate: null,
        isMandatory: false,
        status: 'open',
        amountPerMember: 3000,
        myPaidAmount: 0,
        myRemainingAmount: 3000,
        myStatus: 'unpaid',
        event: {
          id: 'ev-2',
          title: 'Ziar Touba',
          type: 'ziar',
          status: 'cancelled',
          startsAt: '2027-02-22T08:00:00.000Z',
        },
        payments: [],
      },
    ];
    vi.spyOn(collectionsApi, 'getMe').mockResolvedValue(myCols);

    renderWithQuery(<MyCollectionsTab />);

    await waitFor(() => {
      expect(screen.getByText(/Grand Gamou annuel/i)).toBeInTheDocument();
    });
    expect(screen.getByText(/Ziar Touba/i)).toBeInTheDocument();
    expect(screen.getAllByText('Événement annulé')).toHaveLength(1);
    expect(screen.getByRole('link', { name: /Ziar Touba/i })).toHaveAttribute('href', '/events');
  });
});
