import { useEffect, useState } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from './components/AppShell';
import { OfflineShell } from './components/OfflineShell';
import { AuthProvider, useAuth } from './context/AuthContext';
import { AuthPage } from './features/auth/pages/AuthPage';
import { MandatoryPasswordChangePage } from './features/auth/pages/MandatoryPasswordChangePage';
import { SuspendedDahiraPage } from './features/auth/pages/SuspendedDahiraPage';
import { CashPage } from './features/cash/pages/CashPage';
import { MembersPage } from './features/members/pages/MembersPage';
import { MySpacePage } from './features/members/pages/MySpacePage';
import { RolesPage } from './features/roles/pages/RolesPage';
import { SassPage } from './features/sass/pages/SassPage';
import { SuperAdminLoginPage } from './features/super-admin/pages/SuperAdminLoginPage';
import {
  SuperAdminDahirasPage,
  SuperAdminProfilePage,
} from './features/super-admin/pages/SuperAdminPage';
import { queryClient } from './lib/queryClient';

function AppRoutes() {
  const { state, refreshSession, logout } = useAuth();
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  if (!isOnline) {
    return <OfflineShell />;
  }

  if (state.status === 'loading') {
    return (
      <div className="min-h-screen bg-[#FAF8F3] flex items-center justify-center text-sm text-[#404A3B]">
        Chargement de Dahira-Bi…
      </div>
    );
  }

  if (state.status === 'dahira_suspended') {
    return <SuspendedDahiraPage onLogout={() => void logout('dahira')} />;
  }

  if (state.status === 'dahira_password_change_required') {
    return (
      <MandatoryPasswordChangePage
        mode="dahira"
        onSuccess={refreshSession}
        onLogout={() => logout('dahira')}
      />
    );
  }

  if (state.status === 'super_admin_password_change_required') {
    return (
      <MandatoryPasswordChangePage
        mode="super_admin"
        onSuccess={refreshSession}
        onLogout={() => logout('super_admin')}
      />
    );
  }

  if (state.status === 'super_admin_authenticated') {
    const admin = state.data;
    return (
      <Routes>
        <Route
          path="/super-admin"
          element={
            <AppShell
              mode="super_admin"
              title="Gestion des dahiras"
              subtitle="Administration plateforme"
              userName={admin.fullName}
              userBadge="Super admin"
              onLogout={() => void logout('super_admin')}
            >
              <SuperAdminDahirasPage />
            </AppShell>
          }
        />
        <Route
          path="/super-admin/profile"
          element={
            <AppShell
              mode="super_admin"
              title="Mon profil"
              subtitle="Administration plateforme"
              userName={admin.fullName}
              userBadge="Super admin"
              onLogout={() => void logout('super_admin')}
            >
              <SuperAdminProfilePage profile={admin} />
            </AppShell>
          }
        />
        <Route path="*" element={<Navigate to="/super-admin" replace />} />
      </Routes>
    );
  }

  if (state.status === 'dahira_authenticated') {
    const { account, dahira, permissions } = state.data;
    const isDieuwrigne = account.accountType === 'dieuwrigne';
    const canManageMembers = permissions.includes('members:manage');
    const canManageFinances = permissions.includes('finances:manage');
    const defaultRoute = canManageMembers
      ? '/members'
      : canManageFinances
        ? '/sass'
        : '/my-space';

    return (
      <Routes>
        {canManageMembers && (
          <Route
            path="/members"
            element={
              <AppShell
                mode="dahira"
                title="Gestion des membres"
                subtitle={`${dahira.name} — ${dahira.city}`}
                userName={account.fullName}
                userBadge={isDieuwrigne ? 'Dieuwrigne' : 'Délégué'}
                canManageMembers={canManageMembers}
                canManageFinances={canManageFinances}
                isDieuwrigne={isDieuwrigne}
                onLogout={() => void logout('dahira')}
              >
                <MembersPage isDieuwrigne={isDieuwrigne} />
              </AppShell>
            }
          />
        )}
        {canManageFinances && (
          <Route
            path="/sass"
            element={
              <AppShell
                mode="dahira"
                title="Sass mensuel"
                subtitle={`${dahira.name} — ${dahira.city}`}
                userName={account.fullName}
                userBadge={isDieuwrigne ? 'Dieuwrigne' : 'Délégué'}
                canManageMembers={canManageMembers}
                canManageFinances={canManageFinances}
                isDieuwrigne={isDieuwrigne}
                onLogout={() => void logout('dahira')}
              >
                <SassPage />
              </AppShell>
            }
          />
        )}
        {canManageFinances && (
          <Route
            path="/cash"
            element={
              <AppShell
                mode="dahira"
                title="Caisse de la dahira"
                subtitle={`${dahira.name} — ${dahira.city}`}
                userName={account.fullName}
                userBadge={isDieuwrigne ? 'Dieuwrigne' : 'Délégué'}
                canManageMembers={canManageMembers}
                canManageFinances={canManageFinances}
                isDieuwrigne={isDieuwrigne}
                onLogout={() => void logout('dahira')}
              >
                <CashPage />
              </AppShell>
            }
          />
        )}
        {isDieuwrigne && (
          <Route
            path="/roles"
            element={
              <AppShell
                mode="dahira"
                title="Rôles de la dahira"
                subtitle={`${dahira.name} — ${dahira.city}`}
                userName={account.fullName}
                userBadge="Dieuwrigne"
                canManageMembers={canManageMembers}
                canManageFinances={canManageFinances}
                isDieuwrigne={isDieuwrigne}
                onLogout={() => void logout('dahira')}
              >
                <RolesPage />
              </AppShell>
            }
          />
        )}
        <Route
          path="/my-space"
          element={
            <AppShell
              mode="dahira"
              title="Mon espace"
              subtitle={`${dahira.name} — ${dahira.city}`}
              userName={account.fullName}
              userBadge={
                isDieuwrigne
                  ? 'Dieuwrigne'
                  : canManageMembers || canManageFinances
                    ? 'Délégué'
                    : 'Membre'
              }
              canManageMembers={canManageMembers}
              canManageFinances={canManageFinances}
              isDieuwrigne={isDieuwrigne}
              onLogout={() => void logout('dahira')}
            >
              <MySpacePage />
            </AppShell>
          }
        />
        <Route path="*" element={<Navigate to={defaultRoute} replace />} />
      </Routes>
    );
  }

  return (
    <Routes>
      <Route path="/login" element={<AuthPage initialTab="login" />} />
      <Route path="/register" element={<AuthPage initialTab="register" />} />
      <Route path="/super-admin/login" element={<SuperAdminLoginPage />} />
      <Route path="*" element={<Navigate to="/login" replace />} />
    </Routes>
  );
}

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <AuthProvider>
          <AppRoutes />
        </AuthProvider>
      </BrowserRouter>
    </QueryClientProvider>
  );
}

export default App;
