import { describe, expect, it, vi } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { TemporaryPasswordModal } from '../components/TemporaryPasswordModal';
import { OfflineShell } from '../components/OfflineShell';
import { AuthProvider, useAuth } from '../context/AuthContext';
import { AuthPage } from '../features/auth/pages/AuthPage';
import { LoginForm } from '../features/auth/components/LoginForm';
import { RegisterForm } from '../features/auth/components/RegisterForm';
import { SuspendedDahiraPage } from '../features/auth/pages/SuspendedDahiraPage';
import { MemberDetailPanel } from '../features/members/components/MemberDetailPanel';
import { MemberFormModal } from '../features/members/components/MemberFormModal';
import { CreateRoleForm } from '../features/roles/components/CreateRoleForm';
import { RolesList } from '../features/roles/components/RolesList';
import { clearAppCaches } from '../lib/cache';
import { DAHIRA_SUSPENDED_EVENT, httpClient } from '../api/httpClient';
import { authApi } from '../api/auth.api';
import type { MemberItem, RoleItem } from '../api/types';

describe('Frontend TDD — Lot 1 critical UI behaviors & centralized Axios client', () => {
  it('configures centralized Axios httpClient with credentials included', () => {
    expect(httpClient.defaults.withCredentials).toBe(true);
    expect(httpClient.defaults.baseURL).toBe('/api/v1');
  });

  it('L1-04: TemporaryPasswordModal displays one-time warning and temporary password without history', async () => {
    const onClose = vi.fn();
    render(
      <TemporaryPasswordModal
        memberName="Aminata Ndiaye"
        temporaryPassword="K9mP-4xQ2-vR7n"
        onConfirmSaved={onClose}
      />,
    );

    expect(screen.getByText(/Affiché une seule fois/i)).toBeInTheDocument();
    expect(
      screen.getByText(/Ce mot de passe ne sera plus visible après la fermeture de cet écran/i),
    ).toBeInTheDocument();
    expect(screen.getByText('K9mP-4xQ2-vR7n')).toBeInTheDocument();

    const confirmBtn = screen.getByRole('button', { name: /enregistré le mot de passe/i });
    await userEvent.click(confirmBtn);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('RM-16: SuspendedDahiraPage blocks access with no member data and offers logout', async () => {
    const onLogout = vi.fn();
    render(<SuspendedDahiraPage onLogout={onLogout} />);

    expect(screen.getByText(/Dahira suspendue/i)).toBeInTheDocument();
    const logoutBtn = screen.getByRole('button', { name: /Se déconnecter/i });
    await userEvent.click(logoutBtn);
    expect(onLogout).toHaveBeenCalledTimes(1);
  });

  it('L1-cache: OfflineShell shows shell-only banner with no personal/financial data and clearAppCaches clears Cache Storage', async () => {
    render(<OfflineShell />);
    expect(screen.getByText(/Hors connexion/i)).toBeInTheDocument();
    expect(screen.getByText(/aucune donnée personnelle ou financière/i)).toBeInTheDocument();

    const deleteSpy = vi.fn().mockResolvedValue(true);
    Object.defineProperty(window, 'caches', {
      configurable: true,
      value: {
        keys: vi.fn().mockResolvedValue(['workbox-precache-v2']),
        delete: deleteSpy,
      },
    });
    await clearAppCaches();
    expect(deleteSpy).toHaveBeenCalledWith('workbox-precache-v2');
  });

  it('AuthPage hides super admin link from public login/register screens and places illustration left of form', () => {
    const qc = new QueryClient();
    const { container } = render(
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={['/login']}>
          <AuthProvider>
            <AuthPage initialTab="login" />
          </AuthProvider>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(screen.queryByText(/super admin/i)).not.toBeInTheDocument();
    const illustration = screen.getByRole('img', { name: 'Illustration Dahira-Bi' });
    const form = container.querySelector('form')!;
    // Illustration appears before form in DOM order (left column -> right column on lg)
    expect(
      illustration.compareDocumentPosition(form) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it('RM-04 UI: MemberDetailPanel hides edit button on Dieuwrigne profile for delegates, keeps it for Dieuwrigne and regular members', () => {
    const dieuwrigneMember: MemberItem = {
      id: 'm-chef',
      fullName: 'Serigne Modou',
      phone: '771112233',
      memberNumber: 'DH-001',
      joinedAt: '2026-01-01T00:00:00.000Z',
      status: 'active',
      accountType: 'dieuwrigne',
      roles: [],
    };
    const regularMember: MemberItem = {
      ...dieuwrigneMember,
      id: 'm-reg',
      fullName: 'Fatou Fall',
      memberNumber: 'DH-002',
      accountType: 'member',
    };

    const noop = vi.fn();

    const { rerender } = render(
      <MemberDetailPanel
        member={dieuwrigneMember}
        roles={[]}
        isDieuwrigne={false}
        onEdit={noop}
        onRequestResetPassword={noop}
        onRequestStatusChange={noop}
        onAssignRole={noop}
        onRequestRemoveRole={noop}
      />,
    );
    expect(screen.queryByRole('button', { name: 'Modifier la fiche' })).not.toBeInTheDocument();

    rerender(
      <MemberDetailPanel
        member={dieuwrigneMember}
        roles={[]}
        isDieuwrigne={true}
        onEdit={noop}
        onRequestResetPassword={noop}
        onRequestStatusChange={noop}
        onAssignRole={noop}
        onRequestRemoveRole={noop}
      />,
    );
    expect(screen.getByRole('button', { name: 'Modifier la fiche' })).toBeInTheDocument();

    rerender(
      <MemberDetailPanel
        member={regularMember}
        roles={[]}
        isDieuwrigne={false}
        onEdit={noop}
        onRequestResetPassword={noop}
        onRequestStatusChange={noop}
        onAssignRole={noop}
        onRequestRemoveRole={noop}
      />,
    );
    expect(screen.getByRole('button', { name: 'Modifier la fiche' })).toBeInTheDocument();
  });

  it('QA accessibility: form labels are explicitly bound to inputs via htmlFor/id', () => {
    render(<LoginForm disabled={false} submitting={false} onSubmit={vi.fn()} />);
    expect(screen.getByLabelText('Numéro de téléphone')).toHaveAttribute('type', 'tel');
    expect(screen.getByLabelText('Mot de passe')).toHaveAttribute('type', 'password');

    render(<RegisterForm disabled={false} submitting={false} onSubmit={vi.fn()} />);
    expect(screen.getByLabelText('Nom de la dahira')).toHaveAttribute('type', 'text');
    expect(screen.getByLabelText('Ville')).toHaveAttribute('type', 'text');
    expect(screen.getByLabelText('Nom complet du Dieuwrigne')).toHaveAttribute('type', 'text');

    render(
      <MemberFormModal
        mode="create"
        initialValues={{ fullName: '', phone: '', joinedAt: '2026-01-01' }}
        submitting={false}
        error={null}
        onClose={vi.fn()}
        onSubmit={vi.fn()}
      />,
    );
    expect(screen.getByLabelText('Nom complet')).toHaveAttribute('type', 'text');
    expect(screen.getByLabelText('Téléphone')).toHaveAttribute('type', 'tel');
    expect(screen.getByLabelText('Date d’adhésion')).toHaveAttribute('type', 'date');
  });

  it('RolesList displays readable French permission badges without raw codes and CreateRoleForm renders selectable permission cards', async () => {
    const roles: RoleItem[] = [
      {
        id: 'r1',
        code: 'adjoint',
        name: 'Adjoint',
        isSystem: true,
        permissions: ['members:manage', 'finances:manage', 'events:manage', 'lessons:manage'],
      },
    ];
    render(
      <RolesList
        roles={roles}
        members={[]}
        loading={false}
        onAssignMember={vi.fn()}
        onRequestRemoveMember={vi.fn()}
      />,
    );

    expect(screen.getByText('Membres')).toBeInTheDocument();
    expect(screen.getByText('Finances')).toBeInTheDocument();
    expect(screen.getByText('Événements')).toBeInTheDocument();
    expect(screen.getByText('Leçons')).toBeInTheDocument();
    expect(screen.queryByText('members:manage')).not.toBeInTheDocument();
    expect(screen.queryByText('finances:manage')).not.toBeInTheDocument();

    render(
      <CreateRoleForm
        permissions={[
          { id: 'members:manage', label: 'Membres — Gérer les membres' },
          {
            id: 'finances:manage',
            label: 'Finances — Gérer les cotisations, Sass, Diayante et la caisse',
          },
          { id: 'events:manage', label: 'Événements — Gérer les événements et présences' },
          { id: 'lessons:manage', label: 'Leçons — Gérer les leçons' },
        ]}
        submitting={false}
        onCreate={vi.fn().mockResolvedValue(undefined)}
      />,
    );

    expect(screen.getByLabelText('Nom du rôle')).toBeInTheDocument();
    const membersCheckbox = screen.getByLabelText(/Membres — Gérer les membres/i);
    expect(membersCheckbox).toHaveAttribute('type', 'checkbox');
    await userEvent.click(membersCheckbox);
    expect(membersCheckbox).toBeChecked();
  });

  it('QA RM-16: AuthContext immediately transitions to dahira_suspended on dahira:suspended event without page reload', async () => {
    const getMeSpy = vi.spyOn(authApi, 'getMe').mockResolvedValue({
      account: {
        id: 'a1',
        accountType: 'dieuwrigne',
        fullName: 'Modou Diop',
        phone: '771000001',
        mustChangePassword: false,
      },
      dahira: { id: 'd1', name: 'Dahira Test', city: 'Dakar', status: 'active' },
      memberId: 'm1',
      permissions: ['members:manage'],
    });

    function StatusProbe() {
      const { state } = useAuth();
      return <div data-testid="auth-status">{state.status}</div>;
    }

    render(
      <AuthProvider>
        <StatusProbe />
      </AuthProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId('auth-status')).toHaveTextContent('dahira_authenticated');
    });

    act(() => {
      window.dispatchEvent(new CustomEvent(DAHIRA_SUSPENDED_EVENT));
    });

    await waitFor(() => {
      expect(screen.getByTestId('auth-status')).toHaveTextContent('dahira_suspended');
    });

    getMeSpy.mockRestore();
  });
});
