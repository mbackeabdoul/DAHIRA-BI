import { formatDateFr } from '../../lib/format';
import { formatEventDateTime } from '../events/eventsApi';
import type { DashboardAlert } from './dashboardApi';

/**
 * Construit un message de rappel WhatsApp 100 % côté client
 * à partir des seules données d'alerte autorisées par le serveur.
 * Aucun appel réseau tiers, aucun secret ni jeton.
 */
export function buildWhatsAppShareMessage(alert: DashboardAlert, dahiraName: string): string {
  const safeDahira = dahiraName.trim() || 'Dahira-Bi';
  const lines: string[] = [`Assalamu alaykum — ${safeDahira}`, alert.title, alert.message];

  if (alert.type === 'upcoming_event' && alert.startsAt) {
    lines.push(`Date : ${formatEventDateTime(alert.startsAt)}`);
    lines.push('Merci de confirmer votre présence dans votre espace membre.');
  } else if (alert.type === 'collection_due_soon' && alert.dueDate) {
    lines.push(`Échéance : ${formatDateFr(alert.dueDate)}`);
    lines.push('Jërëjëf pour votre participation.');
  } else if (alert.type === 'sass_late') {
    lines.push('Merci à chacun de régulariser sa cotisation Sass.');
  }

  return lines.join('\n');
}

export function buildWhatsAppShareUrl(alert: DashboardAlert, dahiraName: string): string {
  const text = buildWhatsAppShareMessage(alert, dahiraName);
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}
