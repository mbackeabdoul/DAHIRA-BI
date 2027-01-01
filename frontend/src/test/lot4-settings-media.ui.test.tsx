import { afterEach, describe, expect, it, vi } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { httpClient } from '../api/httpClient';
import { membersApi } from '../api/members.api';
import type { MemberItem } from '../api/types';
import { AppShell } from '../components/AppShell';
import { dashboardApi } from '../features/dashboard/dashboardApi';
import { eventsApi } from '../features/events/eventsApi';
import { MemberCardVisual } from '../features/members/components/MemberCardVisual';
import { MemberPhotoUploader } from '../features/members/components/MemberPhotoUploader';
import type { MemberCardDto } from '../features/members/memberCardApi';
import { memberPhotoApi } from '../features/members/memberPhotoApi';
import { MySpacePage } from '../features/members/pages/MySpacePage';
import { SettingsPage } from '../features/settings/SettingsPage';
import { settingsApi, type DahiraSettingsDto, type ListActivityLogsResponse } from '../features/settings/settingsApi';

function renderWithProviders(ui: React.ReactElement) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { retry: false } } });
  return render(<QueryClientProvider client={qc}><MemoryRouter>{ui}</MemoryRouter></QueryClientProvider>);
}

const settingsFixture: DahiraSettingsDto = {
  id: 'dah-1', name: 'Dahira Touba Plateau', city: 'Dakar', address: 'Avenue Blaise Diagne',
  description: 'Dahira communautaire', hasLogo: false, logoUpdatedAt: null,
  createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-10T00:00:00.000Z',
};

const logsFixture: ListActivityLogsResponse = {
  total: 2, limit: 20, offset: 0,
  items: [
    {
      id: 'log-1', category: 'settings', action: 'settings.updated',
      summary: 'Mise à jour des paramètres de la dahira', targetType: 'dahira', targetId: 'dah-1',
      metadata: null, actor: { id: 'acc-1', fullName: 'Serigne Modou', accountType: 'dieuwrigne' },
      createdAt: '2027-02-14T09:30:00.000Z',
    },
    {
      id: 'log-2', category: 'finances', action: 'cash.entry_recorded',
      summary: 'Enregistrement dépense électricité', targetType: 'cash_entry', targetId: 'ce-1',
      metadata: null, actor: { id: 'acc-2', fullName: 'Trésorier Fall', accountType: 'member' },
      createdAt: '2027-02-14T08:15:00.000Z',
    },
  ],
};

const memberFixture: MemberItem = {
  id: 'm-42', fullName: 'Aminata Ndiaye', phone: '771112233', memberNumber: 'DH-042',
  joinedAt: '2026-01-15T00:00:00.000Z', status: 'active', accountType: 'member',
  hasPhoto: false, photoUpdatedAt: null, roles: [],
};

const baseCard: MemberCardDto = {
  memberId: 'm-42', dahiraName: 'Dahira Touba Plateau', dahiraCity: 'Dakar',
  fullName: 'Aminata Ndiaye', memberNumber: 'DH-042', joinedAt: '2026-01-15', status: 'active',
  qrPayload: JSON.stringify({ v: 1, dahira: 'Dahira Touba Plateau', memberNumber: 'DH-042', fullName: 'Aminata Ndiaye', joinedAt: '2026-01-15' }),
  hasPhoto: false, photoUpdatedAt: null, dahiraHasLogo: false, dahiraLogoUpdatedAt: null,
};

afterEach(() => {
  vi.restoreAllMocks();
});

describe('Frontend TDD — Lot 4 C2 : Paramètres, Images, Export, Journal & AppShell', () => {
  it('L4-08 & Q4: SettingsPage updates info, uploads valid PNG logo, rejects SVG and >512Ko, deletes logo', async () => {
    const onSessionChanged = vi.fn().mockResolvedValue(undefined);
    vi.spyOn(settingsApi, 'getSettings').mockResolvedValue(settingsFixture);
    const updateSpy = vi.spyOn(settingsApi, 'updateSettings').mockResolvedValue({ ...settingsFixture, name: 'Dahira Touba Médina' });
    const putSpy = vi.spyOn(httpClient, 'put').mockResolvedValue({
      data: { hasLogo: true, logoMimeType: 'image/png', logoUpdatedAt: '2027-02-15T10:00:00.000Z' },
    });
    const deleteSpy = vi.spyOn(settingsApi, 'deleteLogo').mockResolvedValue({ hasLogo: false, logoUpdatedAt: null });

    const { unmount } = renderWithProviders(<SettingsPage onSessionChanged={onSessionChanged} />);
    const nameInput = await screen.findByLabelText(/Nom de la dahira/i);
    await userEvent.clear(nameInput);
    await userEvent.type(nameInput, 'Dahira Touba Médina');
    await userEvent.click(screen.getByRole('button', { name: /Enregistrer les informations/i }));
    await waitFor(() => {
      expect(updateSpy).toHaveBeenCalledWith(expect.objectContaining({ name: 'Dahira Touba Médina' }));
      expect(onSessionChanged).toHaveBeenCalled();
    });

    const logoInput = screen.getByLabelText(/Choisir un logo/i);
    fireEvent.change(logoInput, { target: { files: [new File(['<svg/>'], 'evil.svg', { type: 'image/svg+xml' })] } });
    expect(await screen.findByRole('alert')).toHaveTextContent(/SVG/i);
    expect(putSpy).not.toHaveBeenCalled();

    fireEvent.change(logoInput, { target: { files: [new File([new Uint8Array(512 * 1024 + 10)], 'huge.png', { type: 'image/png' })] } });
    expect(await screen.findByRole('alert')).toHaveTextContent(/512 Ko/i);
    expect(putSpy).not.toHaveBeenCalled();

    const validPng = new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], 'logo.png', { type: 'image/png' });
    fireEvent.change(logoInput, { target: { files: [validPng] } });
    await waitFor(() => {
      expect(putSpy).toHaveBeenCalledWith('/dahira/logo', validPng, { headers: { 'Content-Type': 'image/png' } });
    });
    unmount();

    vi.spyOn(settingsApi, 'getSettings').mockResolvedValue({ ...settingsFixture, hasLogo: true, logoUpdatedAt: '2027-02-15T10:00:00.000Z' });
    renderWithProviders(<SettingsPage onSessionChanged={onSessionChanged} />);
    await userEvent.click(await screen.findByRole('button', { name: /Supprimer le logo/i }));
    await waitFor(() => expect(deleteSpy).toHaveBeenCalledTimes(1));
  });

  it('L4-09, Q5 & L4-10: SettingsPage downloads JSON backup via blob and filters activity logs', async () => {
    vi.spyOn(settingsApi, 'getSettings').mockResolvedValue(settingsFixture);
    const getSpy = vi.spyOn(httpClient, 'get').mockResolvedValue({
      data: new Blob([JSON.stringify({ formatVersion: 1 })], { type: 'application/json' }),
      headers: { 'content-disposition': 'attachment; filename="dahira-export-2027-02-15.json"' },
    });
    const listLogsSpy = vi
      .spyOn(settingsApi, 'listActivityLogs')
      .mockResolvedValueOnce(logsFixture)
      .mockResolvedValueOnce({ ...logsFixture, total: 1, items: [logsFixture.items[1]] })
      .mockResolvedValueOnce({ ...logsFixture, total: 1, items: [logsFixture.items[1]] });
    const createUrlSpy = vi.fn().mockReturnValue('blob:mock-export');
    const revokeUrlSpy = vi.fn();
    Object.defineProperty(URL, 'createObjectURL', { configurable: true, writable: true, value: createUrlSpy });
    Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, writable: true, value: revokeUrlSpy });

    renderWithProviders(<SettingsPage />);
    await screen.findByLabelText(/Nom de la dahira/i);

    await userEvent.click(screen.getByRole('tab', { name: /Sauvegarde JSON/i }));
    expect(screen.getByText(/aucun mot de passe/i)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /Télécharger la sauvegarde JSON/i }));
    await waitFor(() => {
      expect(getSpy).toHaveBeenCalledWith('/dahira/export', { responseType: 'blob' });
      expect(createUrlSpy).toHaveBeenCalled();
      expect(revokeUrlSpy).toHaveBeenCalledWith('blob:mock-export');
    });

    await userEvent.click(screen.getByRole('tab', { name: /Journal d’activité/i }));
    expect(await screen.findAllByText(/Mise à jour des paramètres de la dahira/i)).not.toHaveLength(0);
    await userEvent.selectOptions(screen.getByLabelText(/Catégorie/i), 'finances');
    await waitFor(() => {
      expect(listLogsSpy).toHaveBeenLastCalledWith(expect.objectContaining({ category: 'finances', offset: 0 }), expect.any(AbortSignal));
    });
    const authorSelect = screen.getByLabelText(/Auteur/i);
    await userEvent.selectOptions(authorSelect, 'acc-2');
    await waitFor(() => {
      expect(listLogsSpy).toHaveBeenLastCalledWith(
        expect.objectContaining({ category: 'finances', actorAccountId: 'acc-2', offset: 0 }),
        expect.any(AbortSignal),
      );
    });
  });

  it('Q4, RM-06 & Q6: MemberPhotoUploader validates/uploads/deletes photos and MemberCardVisual preserves qrPayload', async () => {
    const putSpy = vi.spyOn(httpClient, 'put').mockResolvedValue({
      data: { memberId: 'm-42', hasPhoto: true, photoMimeType: 'image/jpeg', photoUpdatedAt: '2027-02-15T12:00:00.000Z' },
    });
    const deleteSpy = vi.spyOn(memberPhotoApi, 'deleteMemberPhoto').mockResolvedValue({
      memberId: 'm-42', hasPhoto: false, photoUpdatedAt: null,
    });

    const { rerender } = renderWithProviders(
      <MemberPhotoUploader member={{ ...memberFixture, accountType: 'dieuwrigne' }} isDieuwrigne={false} />,
    );
    expect(screen.queryByLabelText(/Photo du membre/i)).not.toBeInTheDocument();

    rerender(<MemberPhotoUploader member={memberFixture} isDieuwrigne={false} />);
    const input = screen.getByLabelText(/Photo du membre/i);
    fireEvent.change(input, { target: { files: [new File(['<svg/>'], 'bad.svg', { type: 'image/svg+xml' })] } });
    expect(await screen.findByText(/SVG/i)).toBeInTheDocument();
    expect(putSpy).not.toHaveBeenCalled();

    const jpegFile = new File([new Uint8Array([0xff, 0xd8, 0xff, 0xe0])], 'photo.jpg', { type: 'image/jpeg' });
    fireEvent.change(input, { target: { files: [jpegFile] } });
    await waitFor(() => {
      expect(putSpy).toHaveBeenCalledWith('/members/m-42/photo', jpegFile, { headers: { 'Content-Type': 'image/jpeg' } });
    });

    rerender(
      <MemberPhotoUploader
        member={{ ...memberFixture, hasPhoto: true, photoUpdatedAt: '2027-02-15T12:00:00.000Z' }}
        isDieuwrigne={false}
      />,
    );
    await userEvent.click(screen.getByRole('button', { name: /Supprimer la photo/i }));
    await waitFor(() => expect(deleteSpy).toHaveBeenCalledWith('m-42'));

    const { rerender: rerenderCard } = render(<MemberCardVisual card={baseCard} />);
    expect(screen.getByAltText('Dahira-Bi')).toHaveAttribute('src', '/logo-dahira-bi.png');
    expect(screen.queryByAltText(/Photo de Aminata Ndiaye/i)).not.toBeInTheDocument();
    expect(screen.getByText('AN')).toBeInTheDocument();

    const cardWithMedia: MemberCardDto = {
      ...baseCard, hasPhoto: true, photoUpdatedAt: '2027-02-15T12:00:00.000Z',
      dahiraHasLogo: true, dahiraLogoUpdatedAt: '2027-02-15T11:00:00.000Z',
    };
    rerenderCard(<MemberCardVisual card={cardWithMedia} />);
    expect(screen.getByAltText(/Logo Dahira Touba Plateau/i)).toHaveAttribute('src', '/api/v1/dahira/logo?v=2027-02-15T11%3A00%3A00.000Z');
    expect(screen.getByAltText(/Photo de Aminata Ndiaye/i)).toHaveAttribute('src', '/api/v1/members/m-42/photo?v=2027-02-15T12%3A00%3A00.000Z');
    expect(JSON.parse(cardWithMedia.qrPayload)).toEqual({
      v: 1, dahira: 'Dahira Touba Plateau', memberNumber: 'DH-042', fullName: 'Aminata Ndiaye', joinedAt: '2026-01-15',
    });
  });

  it('Q6 & RM-22: AppShell exposes /dashboard, /events, /settings (Dieuwrigne only), AlertsBellPopover and custom logo', async () => {
    vi.spyOn(dashboardApi, 'get').mockResolvedValue({
      generatedAt: '2027-02-15T10:00:00.000Z',
      dahira: { id: 'dah-1', name: 'Dahira Test', city: 'Dakar', hasLogo: true, logoUpdatedAt: '2027-02-15T09:00:00.000Z' },
      events: { nextEvent: null, upcomingThisMonthCount: 0, upcomingNext7DaysCount: 0 },
      alertsCount: 1,
      alerts: [{ id: 'a1', type: 'upcoming_event', severity: 'info', title: 'Gamou', message: 'Bientôt', actionPath: '/events' }],
    });

    const { rerender } = renderWithProviders(
      <AppShell
        mode="dahira" title="Tableau de bord" subtitle="Dahira Test — Dakar"
        userName="Serigne Modou" userBadge="Dieuwrigne" canAccessDashboard={true}
        isDieuwrigne={true} dahiraHasLogo={true} dahiraLogoUpdatedAt="2027-02-15T09:00:00.000Z"
        onLogout={vi.fn()}
      >
        <div>Contenu</div>
      </AppShell>,
    );

    expect(screen.getAllByRole('link', { name: /Tableau de bord/i }).length).toBeGreaterThan(0);
    expect(screen.getAllByRole('link', { name: /Événements/i }).length).toBeGreaterThan(0);
    expect(screen.getAllByRole('link', { name: /Paramètres/i }).length).toBeGreaterThan(0);
    const bell = await screen.findByRole('button', { name: /Alertes/i });
    await waitFor(() => expect(within(bell).getByText('1')).toBeInTheDocument());
    expect(screen.getByAltText(/Logo Dahira Test/i)).toHaveAttribute('src', '/api/v1/dahira/logo?v=2027-02-15T09%3A00%3A00.000Z');

    rerender(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter>
          <AppShell
            mode="dahira" title="Mon espace" userName="Membre" userBadge="Membre"
            canAccessDashboard={false} isDieuwrigne={false} dahiraHasLogo={false} onLogout={vi.fn()}
          >
            <div>Contenu</div>
          </AppShell>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(screen.queryByRole('link', { name: /Tableau de bord/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Paramètres/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Alertes/i })).not.toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: /Événements/i }).length).toBeGreaterThan(0);
    expect(screen.getByAltText('Dahira-Bi')).toHaveAttribute('src', '/logo-dahira-bi.png');
  });

  it('Q2: MySpacePage integrates Événements tab displaying MyEventsTab', async () => {
    vi.spyOn(membersApi, 'getMe').mockResolvedValue(memberFixture);
    vi.spyOn(eventsApi, 'getMe').mockResolvedValue([
      {
        id: 'ev-1', title: 'Veillée Xassida', type: 'xassida', startsAt: '2027-02-20T20:00:00.000Z',
        endsAt: null, location: 'Mosquée', description: null, status: 'scheduled',
        cancellationReason: null, isParticipant: true, myRsvpStatus: null,
        myAttendanceStatus: null, linkedCollections: [],
      },
    ]);

    renderWithProviders(<MySpacePage />);
    await screen.findByText('Aminata Ndiaye');
    await userEvent.click(screen.getByRole('tab', { name: /Événements/i }));
    expect(await screen.findByText('Veillée Xassida')).toBeInTheDocument();
  });
});
