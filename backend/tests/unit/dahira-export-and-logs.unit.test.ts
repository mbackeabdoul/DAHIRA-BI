import { describe, expect, it } from 'vitest';
import { DomainError } from '../../src/domain/access-control.js';
import {
  ACTIVITY_CATEGORIES,
  isActivityCategory,
  sanitizeActivityMetadata,
  validateActivityCategory,
  validateActivityLogDateRange,
} from '../../src/domain/activity-log.js';
import {
  assertExportPayloadSafe,
  buildDahiraExportFilename,
  buildDahiraExportPayload,
  DAHIRA_EXPORT_FORMAT_VERSION,
} from '../../src/domain/dahira-export.js';
import { validateDahiraSettingsInput } from '../../src/domain/dahira-settings.js';
import { assertQrPayloadSafe, buildMemberCard } from '../../src/domain/member-card.js';

describe('Domain: Dahira settings, JSON export safety (RM-23), activity logs & card media', () => {
  it('validates dahira settings updates and rejects empty name or city (L4-08)', () => {
    const valid = validateDahiraSettingsInput({
      name: '  Dahira Touba Plateau  ',
      city: '  Dakar  ',
      address: '  Avenue Cheikh Anta Diop  ',
      description: '  Dahira des étudiants  ',
    });
    expect(valid).toEqual({
      name: 'Dahira Touba Plateau',
      city: 'Dakar',
      address: 'Avenue Cheikh Anta Diop',
      description: 'Dahira des étudiants',
    });

    const nullable = validateDahiraSettingsInput({
      address: '   ',
      description: null,
    });
    expect(nullable).toEqual({ address: null, description: null });

    const invalidCases = [
      {},
      { name: '', city: 'Dakar' },
      { name: '   ', city: 'Dakar' },
      { name: 'A', city: 'Dakar' },
      { name: 'Dahira Touba', city: '' },
      { name: 'Dahira Touba', city: '   ' },
      { name: 'Dahira Touba', city: 'D' },
      { address: 'x'.repeat(251) },
      { description: 'x'.repeat(1001) },
    ];
    for (const bad of invalidCases) {
      try {
        validateDahiraSettingsInput(bad);
        expect.fail(`Expected VALIDATION_ERROR for ${JSON.stringify(bad)}`);
      } catch (e) {
        const err = e as DomainError;
        expect(err.statusCode).toBe(400);
        expect(err.code).toBe('VALIDATION_ERROR');
      }
    }
  });

  it('builds a versioned dahira JSON export and Dakar filename without secrets (RM-23)', () => {
    const exportedAt = new Date('2027-02-15T14:30:00.000Z');
    expect(buildDahiraExportFilename(exportedAt)).toBe('dahira-export-2027-02-15.json');

    const payload = buildDahiraExportPayload({
      exportedAt,
      dahira: {
        id: 'd-1',
        name: 'Dahira Touba',
        city: 'Dakar',
        address: 'Plateau',
        description: null,
        status: 'active',
        hasLogo: true,
        logoUpdatedAt: '2027-02-01T10:00:00.000Z',
        createdAt: '2027-01-01T00:00:00.000Z',
      },
      members: [{ id: 'm-1', fullName: 'Modou Diop', memberNumber: 'DH-001', hasPhoto: false }],
      roles: [{ id: 'r-1', name: 'Trésorier', permissionIds: ['finances:manage'] }],
      sass: { config: null, monthlyRates: [], payments: [], exemptions: [] },
      collections: [],
      diayante: { campaigns: [], donations: [] },
      cashEntries: [],
      events: [],
      activityLogs: [],
    });

    expect(payload.formatVersion).toBe(DAHIRA_EXPORT_FORMAT_VERSION);
    expect(payload.exportedAt).toBe('2027-02-15T14:30:00.000Z');
    expect(() => assertExportPayloadSafe(payload)).not.toThrow();
  });

  it('blocks any nested forbidden secret key, binary bytes or argon2 hash in export payload (RM-23)', () => {
    const forbiddenPayloads: unknown[] = [
      { members: [{ id: 'm1', passwordHash: 'abc' }] },
      { members: [{ id: 'm1', password_hash: 'abc' }] },
      { members: [{ id: 'm1', temporaryPassword: 'Temp123!' }] },
      { sessions: [{ tokenHash: 'xyz' }] },
      { nested: { deep: [{ apiSecret: '123' }] } },
      { dahira: { logoBytes: new Uint8Array([1, 2, 3]) } },
      { members: [{ id: 'm1', note: '$argon2id$v=19$m=65536,t=3,p=4$fake' }] },
    ];

    for (const bad of forbiddenPayloads) {
      try {
        assertExportPayloadSafe(bad);
        expect.fail(`Expected INTERNAL_ERROR for ${JSON.stringify(bad)}`);
      } catch (e) {
        const err = e as DomainError;
        expect(err.statusCode).toBe(500);
        expect(err.code).toBe('INTERNAL_ERROR');
      }
    }
  });

  it('validates activity log categories, date ranges and recursively strips sensitive metadata', () => {
    expect(ACTIVITY_CATEGORIES).toEqual(['members', 'roles', 'finances', 'events', 'settings']);
    expect(isActivityCategory('events')).toBe(true);
    expect(isActivityCategory('unknown')).toBe(false);
    expect(validateActivityCategory('finances')).toBe('finances');
    expect(() => validateActivityCategory('inconnue')).toThrowError(DomainError);

    expect(sanitizeActivityMetadata(null)).toBeNull();
    expect(sanitizeActivityMetadata(undefined)).toBeNull();

    const sanitized = sanitizeActivityMetadata({
      memberId: 'm-1',
      memberNumber: 'DH-001',
      temporaryPassword: 'SecretPassword123!',
      passwordHash: '$argon2id$v=19$...',
      tokenHash: 'tok',
      nested: {
        okField: 'kept',
        secretValue: 'dropped',
        cookieHeader: 'dropped',
        leakedHash: '$argon2id$v=19$m=65536$abc',
      },
      list: [{ keep: 1, authorization: 'Bearer xxx' }],
    });

    expect(sanitized).toEqual({
      memberId: 'm-1',
      memberNumber: 'DH-001',
      nested: { okField: 'kept' },
      list: [{ keep: 1 }],
    });

    const range = validateActivityLogDateRange('2027-02-01', '2027-02-15');
    expect(range.fromDate).toBeInstanceOf(Date);
    expect(range.toDate).toBeInstanceOf(Date);

    for (const [from, to] of [
      ['2027-02-20T00:00:00Z', '2027-02-10T00:00:00Z'],
      ['date-invalide', null],
      [null, 'not-a-date'],
    ] as const) {
      expect(() => validateActivityLogDateRange(from, to)).toThrowError(DomainError);
    }
  });

  it('extends MemberCardDto with optional photo/logo metadata without altering QR payload (Q4)', () => {
    const card = buildMemberCard({
      memberId: 'm-42',
      dahiraName: 'Dahira Touba Dakar',
      dahiraCity: 'Dakar',
      fullName: 'Fatou Sall',
      memberNumber: 'DH-042',
      joinedAt: '2027-01-10T00:00:00.000Z',
      status: 'active',
      hasPhoto: true,
      photoUpdatedAt: new Date('2027-02-01T12:00:00.000Z'),
      dahiraHasLogo: true,
      dahiraLogoUpdatedAt: '2027-02-02T08:00:00.000Z',
    });

    expect(card.memberId).toBe('m-42');
    expect(card.hasPhoto).toBe(true);
    expect(card.photoUpdatedAt).toBe('2027-02-01T12:00:00.000Z');
    expect(card.dahiraHasLogo).toBe(true);
    expect(card.dahiraLogoUpdatedAt).toBe('2027-02-02T08:00:00.000Z');

    const qr = assertQrPayloadSafe(card.qrPayload);
    expect(Object.keys(qr).sort()).toEqual(['dahira', 'fullName', 'joinedAt', 'memberNumber', 'v']);
    expect(card.qrPayload).not.toContain('hasPhoto');
    expect(card.qrPayload).not.toContain('logo');
    expect(card.qrPayload).not.toContain('m-42');
  });
});
