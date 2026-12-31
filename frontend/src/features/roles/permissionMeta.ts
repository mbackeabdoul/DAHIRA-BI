import { BookOpen, Calendar, Shield, Users, Wallet, type LucideIcon } from 'lucide-react';

export interface PermissionDisplayMeta {
  id: string;
  title: string;
  description: string;
  icon: LucideIcon;
  badgeBg: string;
  badgeText: string;
  badgeBorder: string;
}

const PERMISSION_META_MAP: Record<string, PermissionDisplayMeta> = {
  'members:manage': {
    id: 'members:manage',
    title: 'Membres',
    description: 'Gérer les membres',
    icon: Users,
    badgeBg: 'bg-emerald-50',
    badgeText: 'text-[#14532D]',
    badgeBorder: 'border-emerald-200',
  },
  'finances:manage': {
    id: 'finances:manage',
    title: 'Finances',
    description: 'Gérer les cotisations, Sass, Diayante et la caisse',
    icon: Wallet,
    badgeBg: 'bg-amber-50',
    badgeText: 'text-[#854D0E]',
    badgeBorder: 'border-amber-200',
  },
  'events:manage': {
    id: 'events:manage',
    title: 'Événements',
    description: 'Gérer les événements et présences',
    icon: Calendar,
    badgeBg: 'bg-teal-50',
    badgeText: 'text-teal-900',
    badgeBorder: 'border-teal-200',
  },
  'lessons:manage': {
    id: 'lessons:manage',
    title: 'Leçons',
    description: 'Gérer les leçons',
    icon: BookOpen,
    badgeBg: 'bg-stone-100',
    badgeText: 'text-[#404A3B]',
    badgeBorder: 'border-stone-200',
  },
};

export function getPermissionMeta(id: string, fallbackLabel?: string): PermissionDisplayMeta {
  const known = PERMISSION_META_MAP[id];
  if (known) return known;

  const parts = fallbackLabel ? fallbackLabel.split('—').map((p) => p.trim()) : [];
  return {
    id,
    title: parts[0] || id,
    description: parts[1] || fallbackLabel || id,
    icon: Shield,
    badgeBg: 'bg-[#14532D]/10',
    badgeText: 'text-[#14532D]',
    badgeBorder: 'border-[#14532D]/20',
  };
}

export function getMemberInitials(fullName: string): string {
  const parts = fullName
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0] ?? ''}${parts[parts.length - 1]![0] ?? ''}`.toUpperCase();
}
