import { afterEach, describe, expect, it, vi } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { membersApi } from '../api/members.api';
import { CollectionDetailModal } from '../features/collections/CollectionDetailModal';
import { collectionsApi } from '../features/collections/collectionsApi';
import { CreateCollectionModal } from '../features/collections/CreateCollectionModal';
import {
  eventsApi,
  type EventDetailDto,
  type EventListItemDto,
  type MyEventItemDto,
} from '../features/events/eventsApi';
import { EventsPage } from '../features/events/EventsPage';
import { MyEventsTab } from '../features/events/MyEventsTab';
import { openCollectionDetailFixture, openCollectionFixture } from './lot3Fixtures';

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

const summaryFixture = {
  totalParticipants: 2,
  presentCount: 1,
  absentCount: 0,
  excusedCount: 0,
  unmarkedCount: 1,
  attendanceRatePercent: 50,
  rsvpGoingCount: 1,
  rsvpMaybeCount: 1,
  rsvpNotGoingCount: 0,
};

const scheduledEvent: EventListItemDto = {
  id: 'ev-1',
  title: 'Grand Gamou annuel',
  type: 'gamou',
  startsAt: '2027-02-15T18:00:00.000Z',
  endsAt: '2027-02-15T22:00:00.000Z',
  location: 'Siège de la dahira',
  description: 'Célébration annuelle',
  status: 'scheduled',
  cancelledAt: null,
  cancellationReason: null,
  myRsvpStatus: 'going',
  myAttendanceStatus: null,
  linkedCollectionsCount: 1,
  attendanceSummary: summaryFixture,
};

const cancelledEvent: EventListItemDto = {
  ...scheduledEvent,
  id: 'ev-2',
  title: 'Ziar Touba',
  type: 'ziar',
  startsAt: '2027-02-22T08:00:00.000Z',
  status: 'cancelled',
  cancelledAt: '2027-02-10T10:00:00.000Z',
  cancellationReason: 'Report logistique',
  linkedCollectionsCount: 0,
};

const managerDetail: EventDetailDto = {
  ...scheduledEvent,
  linkedCollections: [
    {
      id: 'col-1',
      name: 'Collecte Gamou 2027',
      status: 'open',
      dueDate: '2027-02-14T00:00:00.000Z',
      isMandatory: true,
      totalCollected: 20000,
      effectiveTargetAmount: 50000,
      progressPercent: 40,
    },
  ],
  participants: [
    {
      memberId: 'm-1',
      fullName: 'Aminata Ndiaye',
      memberNumber: 'DH-001',
      memberStatus: 'active',
      rsvpStatus: 'going',
      rsvpUpdatedAt: '2027-02-01T10:00:00.000Z',
      attendanceStatus: 'present',
      attendanceMarkedAt: '2027-02-15T18:30:00.000Z',
    },
    {
      memberId: 'm-2',
      fullName: 'Moussa Diop',
      memberNumber: 'DH-002',
      memberStatus: 'active',
      rsvpStatus: 'maybe',
      rsvpUpdatedAt: '2027-02-02T10:00:00.000Z',
      attendanceStatus: null,
      attendanceMarkedAt: null,
    },
  ],
};

afterEach(() => {
  vi.restoreAllMocks();
});

describe('Frontend TDD — Lot 4 C1 : Événements, Présences, RSVP & Lien Collecte', () => {
  it('L4-02: lists events with filters, hides actions when !canManageEvents, and toggles calendar', async () => {
    const listSpy = vi.spyOn(eventsApi, 'list').mockResolvedValue([scheduledEvent, cancelledEvent]);
    vi.spyOn(eventsApi, 'getDetail').mockResolvedValue({
      ...scheduledEvent,
      attendanceSummary: undefined,
      linkedCollections: [
        { id: 'col-1', name: 'Collecte Gamou 2027', status: 'open', dueDate: null, isMandatory: true },
      ],
    });

    renderWithProviders(<EventsPage canManageEvents={false} />);

    await waitFor(() => expect(screen.getAllByText('Grand Gamou annuel').length).toBeGreaterThan(0));
    expect(screen.queryByRole('button', { name: /Nouvel événement/i })).not.toBeInTheDocument();

    // Opening detail as non-manager hides Edit/Cancel/Attendance & financial amounts omitted by server
    await userEvent.click(screen.getAllByRole('button', { name: /Détails/i })[0]);
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Collecte Gamou 2027')).toBeInTheDocument();
    expect(within(dialog).queryByText(/FCFA/i)).not.toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: /Participants & présences/i })).not.toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: /Fermer/i }));

    await userEvent.selectOptions(screen.getByLabelText(/Type d’événement/i), 'gamou');
    await waitFor(() => {
      expect(listSpy).toHaveBeenCalledWith(expect.objectContaining({ type: 'gamou' }), expect.any(AbortSignal));
    });

    await userEvent.click(screen.getByRole('button', { name: /^Calendrier$/i }));
    await waitFor(() => {
      expect(listSpy).toHaveBeenCalledWith(
        expect.objectContaining({ month: expect.stringMatching(/^\d{4}-\d{2}$/) }),
        expect.any(AbortSignal),
      );
    });
    expect(screen.getByRole('button', { name: /Mois suivant/i })).toBeInTheDocument();
  });

  it('L4-01: opens EventFormModal with all 6 mouride types for events:manage and creates event', async () => {
    vi.spyOn(eventsApi, 'list').mockResolvedValue([]);
    const createSpy = vi.spyOn(eventsApi, 'create').mockResolvedValue(managerDetail);

    renderWithProviders(<EventsPage canManageEvents />);
    await userEvent.click(await screen.findByRole('button', { name: /Nouvel événement/i }));

    const dialog = screen.getByRole('dialog');
    const typeSelect = within(dialog).getByLabelText(/Type d’événement/i);
    for (const label of ['Réunion', 'Gamou', 'Magal', 'Ziar', 'Xassida', 'Autre']) {
      expect(within(typeSelect).getByRole('option', { name: label })).toBeInTheDocument();
    }

    await userEvent.type(within(dialog).getByLabelText(/Titre/i), 'Séance Xassida');
    await userEvent.selectOptions(typeSelect, 'xassida');
    await userEvent.type(within(dialog).getByLabelText(/Date et heure de début/i), '2027-02-20T21:00');
    await userEvent.type(within(dialog).getByLabelText(/Lieu/i), 'Siège');
    await userEvent.click(within(dialog).getByRole('button', { name: /Créer l’événement/i }));

    await waitFor(() => {
      expect(createSpy).toHaveBeenCalledWith(
        expect.objectContaining({ title: 'Séance Xassida', type: 'xassida', location: 'Siège' }),
      );
    });
  });

  it('L4-01, L4-03, L4-05: handles attendance, eventsApi.fetchActiveMembers picker (never membersApi.list), and motivated cancellation', async () => {
    vi.spyOn(eventsApi, 'list').mockResolvedValue([scheduledEvent]);
    vi.spyOn(eventsApi, 'getDetail').mockResolvedValue(managerDetail);
    const membersListSpy = vi.spyOn(membersApi, 'list');
    const activeMembersSpy = vi.spyOn(eventsApi, 'fetchActiveMembers').mockResolvedValue([
      { id: 'm-1', fullName: 'Aminata Ndiaye', memberNumber: 'DH-001' },
      { id: 'm-3', fullName: 'Fatou Fall', memberNumber: 'DH-003' },
    ]);
    const syncSpy = vi.spyOn(eventsApi, 'syncParticipants').mockResolvedValue({
      eventId: 'ev-1',
      attendanceSummary: summaryFixture,
      participants: managerDetail.participants!,
    });
    const markSpy = vi.spyOn(eventsApi, 'markAttendance').mockResolvedValue({
      eventId: 'ev-1',
      attendanceSummary: summaryFixture,
      participants: managerDetail.participants!,
    });
    const cancelSpy = vi.spyOn(eventsApi, 'cancel').mockResolvedValue({
      ...managerDetail,
      status: 'cancelled',
      cancellationReason: 'Intempéries',
    });

    renderWithProviders(<EventsPage canManageEvents />);
    await waitFor(() => expect(screen.getAllByRole('button', { name: /Détails/i }).length).toBeGreaterThan(0));
    await userEvent.click(screen.getAllByRole('button', { name: /Détails/i })[0]);

    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Collecte Gamou 2027')).toBeInTheDocument();
    expect(within(dialog).getByText(/20[\s\u202f]000 FCFA/)).toBeInTheDocument();

    await userEvent.click(within(dialog).getByRole('button', { name: /Participants & présences/i }));
    await userEvent.click(within(dialog).getByRole('button', { name: /Ajouter tous les membres actifs/i }));
    await waitFor(() => expect(syncSpy).toHaveBeenCalledWith('ev-1', { mode: 'all_active' }));

    await userEvent.click(within(dialog).getByRole('button', { name: /Sélectionner des membres/i }));
    await waitFor(() => {
      expect(within(dialog).getByLabelText(/Fatou Fall/i)).toBeInTheDocument();
    });
    expect(activeMembersSpy).toHaveBeenCalled();
    expect(membersListSpy).not.toHaveBeenCalled();
    await userEvent.click(within(dialog).getByLabelText(/Fatou Fall/i));
    await userEvent.click(within(dialog).getByRole('button', { name: /Ajouter la sélection/i }));
    await waitFor(() => expect(syncSpy).toHaveBeenCalledWith('ev-1', { mode: 'selected', memberIds: ['m-3'] }));

    await userEvent.click(within(dialog).getAllByRole('button', { name: /^Absent$/i })[0]);
    await waitFor(() => expect(markSpy).toHaveBeenCalledWith('ev-1', [{ memberId: 'm-1', status: 'absent' }]));

    await userEvent.click(within(dialog).getByRole('button', { name: /Annuler l’événement/i }));
    const cancelDialog = screen.getAllByRole('dialog').at(-1)!;
    expect(within(cancelDialog).getByText(/collectes.*caisse.*intactes/i)).toBeInTheDocument();
    await userEvent.type(within(cancelDialog).getByLabelText(/Motif d’annulation/i), 'Intempéries');
    await userEvent.click(within(cancelDialog).getByRole('button', { name: /Confirmer l’annulation/i }));
    await waitFor(() => expect(cancelSpy).toHaveBeenCalledWith('ev-1', 'Intempéries'));
  });

  it('L4-04: MyEventsTab separates official attendance badge from RSVP selector and disables cancelled RSVP', async () => {
    const myEvents: MyEventItemDto[] = [
      {
        id: 'ev-1', title: 'Réunion mensuelle', type: 'reunion', startsAt: '2027-02-18T18:00:00.000Z',
        endsAt: null, location: 'Siège', description: null, status: 'scheduled', cancellationReason: null,
        isParticipant: true, myRsvpStatus: 'maybe', myAttendanceStatus: 'present', linkedCollections: [],
      },
      {
        id: 'ev-2', title: 'Ziar annulé', type: 'ziar', startsAt: '2027-02-22T08:00:00.000Z',
        endsAt: null, location: 'Touba', description: null, status: 'cancelled', cancellationReason: 'Reporté',
        isParticipant: false, myRsvpStatus: null, myAttendanceStatus: null, linkedCollections: [],
      },
    ];
    vi.spyOn(eventsApi, 'getMe').mockResolvedValue(myEvents);
    const rsvpSpy = vi.spyOn(eventsApi, 'upsertRsvp').mockResolvedValue({
      eventId: 'ev-1', memberId: 'm-1', rsvpStatus: 'going',
      rsvpUpdatedAt: '2027-02-15T10:00:00.000Z', attendanceStatus: 'present',
    });

    renderWithProviders(<MyEventsTab />);

    await waitFor(() => expect(screen.getByText('Réunion mensuelle')).toBeInTheDocument());
    expect(screen.getAllByText(/Présence officielle/i).length).toBe(2);
    expect(screen.getByText('Présent')).toBeInTheDocument();
    expect(screen.getByText(/RSVP fermé/i)).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: /^Participe$/i }));
    await waitFor(() => expect(rsvpSpy).toHaveBeenCalledWith('ev-1', 'going'));
  });

  it('L4-05: links event during collection creation and shows cancelled badge + relink in CollectionDetailModal', async () => {
    vi.spyOn(eventsApi, 'list').mockResolvedValue([scheduledEvent]);
    const createSpy = vi.spyOn(collectionsApi, 'create').mockResolvedValue(openCollectionFixture);

    const { unmount } = renderWithProviders(<CreateCollectionModal onClose={vi.fn()} />);
    const eventSelect = await screen.findByLabelText(/Événement lié/i);
    await waitFor(() => expect(within(eventSelect).getByText(/Grand Gamou annuel/i)).toBeInTheDocument());

    await userEvent.type(screen.getByLabelText(/Nom de la collecte/i), 'Collecte Gamou');
    await userEvent.type(screen.getByLabelText(/Objectif global/i), '50000');
    await userEvent.selectOptions(eventSelect, 'ev-1');
    await userEvent.click(screen.getByRole('button', { name: /Créer la collecte/i }));
    await waitFor(() => expect(createSpy).toHaveBeenCalledWith(expect.objectContaining({ eventId: 'ev-1' })));
    unmount();

    vi.spyOn(collectionsApi, 'getDetail').mockResolvedValue({
      ...openCollectionDetailFixture,
      collection: {
        ...openCollectionFixture,
        event: { id: 'ev-2', title: 'Ziar Touba', type: 'ziar', status: 'cancelled', startsAt: '2027-02-22T08:00:00.000Z' },
      },
    });
    const linkSpy = vi.spyOn(collectionsApi, 'linkEvent').mockResolvedValue({ ...openCollectionFixture, event: null });

    renderWithProviders(<CollectionDetailModal collectionId="col-1" onClose={vi.fn()} />);
    await waitFor(() => expect(screen.getByText('Événement annulé')).toBeInTheDocument());
    expect(screen.getAllByText(/Ziar Touba/i).length).toBeGreaterThan(0);

    await userEvent.selectOptions(screen.getByLabelText(/Événement rattaché/i), '');
    await userEvent.click(screen.getByRole('button', { name: /Mettre à jour le lien/i }));
    await waitFor(() => expect(linkSpy).toHaveBeenCalledWith('col-1', null));
  });
});
