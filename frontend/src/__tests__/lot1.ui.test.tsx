import { describe, expect, it, vi } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { TemporaryPasswordModal } from '../components/TemporaryPasswordModal';
import { OfflineShell } from '../components/OfflineShell';
import { AuthProvider } from '../context/AuthContext';
import { AuthPage } from '../features/auth/pages/AuthPage';
import { SuspendedDahiraPage } from '../features/auth/pages/SuspendedDahiraPage';
import { clearAppCaches } from '../lib/cache';
import { httpClient } from '../api/httpClient';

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

  it('AuthPage hides super admin link from public login/register screens', () => {
    const qc = new QueryClient();
    render(
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={['/login']}>
          <AuthProvider>
            <AuthPage initialTab="login" />
          </AuthProvider>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(screen.queryByText(/super admin/i)).not.toBeInTheDocument();
  });
});
