import type { ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  Building2,
  CalendarDays,
  Coins,
  FileBarChart2,
  FolderKanban,
  HeartHandshake,
  Landmark,
  LayoutDashboard,
  LogOut,
  Settings,
  Shield,
  User,
  Users,
} from 'lucide-react';
import { AlertsBellPopover } from '../features/dashboard/AlertsBellPopover';
import { getDahiraLogoUrl } from '../features/members/memberPhotoApi';

interface NavItem {
  to: string;
  label: string;
  icon: typeof Users;
}

interface AppShellProps {
  mode: 'dahira' | 'super_admin';
  title: string;
  subtitle?: string;
  userName: string;
  userBadge: string;
  canAccessDashboard?: boolean;
  canManageMembers?: boolean;
  canManageFinances?: boolean;
  isDieuwrigne?: boolean;
  dahiraHasLogo?: boolean;
  dahiraLogoUpdatedAt?: string | null;
  onLogout: () => void;
  children: ReactNode;
}

export function AppShell({
  mode,
  title,
  subtitle,
  userName,
  userBadge,
  canAccessDashboard = false,
  canManageMembers = false,
  canManageFinances = false,
  isDieuwrigne = false,
  dahiraHasLogo = false,
  dahiraLogoUpdatedAt = null,
  onLogout,
  children,
}: AppShellProps) {
  const location = useLocation();
  const customLogoAlt = subtitle ? `Logo ${subtitle.split(' — ')[0]}` : 'Logo de la dahira';

  const navItems: NavItem[] =
    mode === 'super_admin'
      ? [
          { to: '/super-admin', label: 'Dahiras', icon: Building2 },
          { to: '/super-admin/profile', label: 'Mon profil', icon: User },
        ]
      : [
          ...(canAccessDashboard
            ? [{ to: '/dashboard', label: 'Tableau de bord', icon: LayoutDashboard }]
            : []),
          ...(canManageMembers ? [{ to: '/members', label: 'Membres', icon: Users }] : []),
          ...(canManageFinances
            ? [
                { to: '/sass', label: 'Sass mensuel', icon: Coins },
                { to: '/collections', label: 'Collectes', icon: FolderKanban },
                { to: '/diayante', label: 'Diayante', icon: HeartHandshake },
                { to: '/cash', label: 'Caisse', icon: Landmark },
                { to: '/reports', label: 'Rapports', icon: FileBarChart2 },
              ]
            : []),
          { to: '/events', label: 'Événements', icon: CalendarDays },
          ...(isDieuwrigne
            ? [
                { to: '/roles', label: 'Rôles', icon: Shield },
                { to: '/settings', label: 'Paramètres', icon: Settings },
              ]
            : []),
          { to: '/my-space', label: 'Mon espace', icon: User },
        ];

  return (
    <div className="min-h-screen md:h-screen md:overflow-hidden print:min-h-0 print:h-auto print:block print:overflow-visible bg-[#FAF8F3] print:bg-white flex flex-col md:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex md:w-64 md:h-screen md:flex-col bg-[#14532D] text-white shrink-0 islamic-pattern overflow-y-auto print:hidden">
        <div className="px-5 py-5 border-b border-white/10 flex items-center gap-3">
          {mode === 'dahira' && dahiraHasLogo ? (
            <img
              src={getDahiraLogoUrl(dahiraLogoUpdatedAt)}
              alt={customLogoAlt}
              className="w-10 h-10 rounded-lg bg-[#FAF8F3] p-0.5 object-contain shrink-0"
            />
          ) : (
            <img
              src="/logo-dahira-bi.png"
              alt="Dahira-Bi"
              className="w-10 h-10 rounded-lg bg-[#FAF8F3] p-0.5 object-contain shrink-0"
            />
          )}
          <div className="min-w-0">
            <p className="font-display font-bold text-lg leading-tight">
              <span>Dahira</span>
              <span className="text-[#C9A227]">-Bi</span>
            </p>
            {subtitle && <p className="text-xs text-white/75 truncate mt-0.5">{subtitle}</p>}
          </div>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1" aria-label="Navigation principale">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = location.pathname === item.to;
            return (
              <Link
                key={item.to}
                to={item.to}
                className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                  active
                    ? 'bg-white/15 text-white border-l-4 border-[#C9A227]'
                    : 'text-white/80 hover:bg-white/10 hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="p-3 border-t border-white/10">
          <button
            type="button"
            onClick={onLogout}
            className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium text-white/85 hover:bg-white/10 transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>Déconnexion</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 md:h-screen md:overflow-hidden print:h-auto print:min-h-0 print:block print:overflow-visible">
        {/* Desktop Top Navbar / Mobile Header */}
        <header className="print:hidden shrink-0 bg-[#14532D] md:bg-white text-white md:text-[#181D16] border-b border-[#E5E2D9] px-4 md:px-8 py-3.5 flex items-center justify-between gap-4">
          <div className="min-w-0">
            <h1 className="font-display text-lg md:text-xl font-bold truncate">{title}</h1>
            {subtitle && (
              <p className="text-xs text-white/80 md:text-[#404A3B] truncate md:hidden">
                {subtitle}
              </p>
            )}
          </div>
          <div className="flex items-center gap-3 shrink-0">
            {mode === 'dahira' && canAccessDashboard && (
              <div className="print:hidden">
                <AlertsBellPopover enabled />
              </div>
            )}
            <div className="text-right hidden sm:block">
              <p className="text-sm font-semibold leading-tight">{userName}</p>
              <p className="text-xs text-white/80 md:text-[#404A3B]">{userBadge}</p>
            </div>
            <button
              type="button"
              onClick={onLogout}
              className="md:hidden inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/15 text-xs font-semibold text-white cursor-pointer"
              aria-label="Se déconnecter"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Quitter</span>
            </button>
          </div>
        </header>

        <main className="flex-1 md:overflow-y-auto print:block print:overflow-visible">
          <div className="p-4 md:p-8 pb-24 md:pb-8 print:p-0 print:m-0 max-w-6xl w-full mx-auto print:max-w-none">
            {children}
          </div>
        </main>
      </div>

      {/* Mobile Fixed Bottom Navigation Bar */}
      <nav
        className="print:hidden md:hidden fixed bottom-0 inset-x-0 z-40 bg-white border-t border-[#E5E2D9] px-2 py-2 flex items-center justify-start sm:justify-around gap-1 overflow-x-auto shadow-[0_-4px_16px_rgba(20,83,45,0.08)]"
        aria-label="Navigation mobile"
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = location.pathname === item.to;
          return (
            <Link
              key={item.to}
              to={item.to}
              className={`shrink-0 min-w-[68px] min-h-[44px] flex flex-col items-center justify-center gap-1 px-2.5 py-1 rounded-xl text-[11px] font-semibold whitespace-nowrap ${
                active ? 'text-[#14532D]' : 'text-[#707A6A]'
              }`}
            >
              <Icon className={`w-5 h-5 ${active ? 'text-[#14532D]' : 'text-[#707A6A]'}`} />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
