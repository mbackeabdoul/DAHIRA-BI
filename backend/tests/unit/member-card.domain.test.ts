import { describe, expect, it } from 'vitest';
import { DomainError } from '../../src/domain/access-control.js';
import {
  assertMemberCanReceiveCard,
  assertQrPayloadSafe,
  buildMemberCard,
  buildMemberCardQrPayload,
  formatJoinedDateDakar,
} from '../../src/domain/member-card.js';

describe('Domain: Member card issuance and non-sensitive QR payload (L3-12, L3-13, Q6, RM-13)', () => {
  it('builds a valid member card for an active member with deterministic non-sensitive QR payload', () => {
    const card = buildMemberCard({
      dahiraName: '  Dahira Touba Dakar  ',
      dahiraCity: '  Dakar  ',
      fullName: '  Modou Ndiaye  ',
      memberNumber: 'DH-007',
      joinedAt: new Date('2026-01-15T14:30:00.000Z'),
      status: 'active',
    });

    expect(card).toEqual({
      dahiraName: 'Dahira Touba Dakar',
      dahiraCity: 'Dakar',
      fullName: 'Modou Ndiaye',
      memberNumber: 'DH-007',
      joinedAt: '2026-01-15',
      status: 'active',
      qrPayload: JSON.stringify({
        v: 1,
        dahira: 'Dahira Touba Dakar',
        memberNumber: 'DH-007',
        fullName: 'Modou Ndiaye',
        joinedAt: '2026-01-15',
      }),
    });

    const parsed = assertQrPayloadSafe(card.qrPayload);
    expect(Object.keys(parsed).sort()).toEqual([
      'dahira',
      'fullName',
      'joinedAt',
      'memberNumber',
      'v',
    ]);
    expect(card.qrPayload).not.toContain('77');
    expect(card.qrPayload).not.toContain('password');
    expect(card.qrPayload).not.toContain('token');
    expect(card.qrPayload).not.toContain('balance');
  });

  it('rejects issuing a card for a disabled member with 400 MEMBER_DISABLED (Q6)', () => {
    try {
      assertMemberCanReceiveCard('disabled');
      expect.fail('Expected MEMBER_DISABLED');
    } catch (e) {
      const err = e as DomainError;
      expect(err.statusCode).toBe(400);
      expect(err.code).toBe('MEMBER_DISABLED');
    }

    try {
      buildMemberCard({
        dahiraName: 'Dahira Touba',
        dahiraCity: 'Dakar',
        fullName: 'Membre Désactivé',
        memberNumber: 'DH-009',
        joinedAt: '2026-02-01T00:00:00.000Z',
        status: 'disabled',
      });
      expect.fail('Expected MEMBER_DISABLED');
    } catch (e) {
      const err = e as DomainError;
      expect(err.statusCode).toBe(400);
      expect(err.code).toBe('MEMBER_DISABLED');
    }
  });

  it('rejects QR payloads containing sensitive or unexpected fields (Q6 strict whitelist)', () => {
    const forbiddenPayloads = [
      JSON.stringify({
        v: 1,
        dahira: 'Dahira',
        memberNumber: 'DH-001',
        fullName: 'Aliou',
        joinedAt: '2026-01-01',
        phone: '771234567',
      }),
      JSON.stringify({
        v: 1,
        dahira: 'Dahira',
        memberNumber: 'DH-001',
        fullName: 'Aliou',
        joinedAt: '2026-01-01',
        balance: 50000,
      }),
      JSON.stringify({
        v: 2,
        dahira: 'Dahira',
        memberNumber: 'DH-001',
        fullName: 'Aliou',
        joinedAt: '2026-01-01',
      }),
      'not-json',
    ];

    for (const bad of forbiddenPayloads) {
      expect(() => assertQrPayloadSafe(bad)).toThrowError(DomainError);
    }
  });

  it('formats joinedAt in Africa/Dakar date format and rejects invalid dates', () => {
    expect(formatJoinedDateDakar('2026-06-15T23:45:00.000Z')).toBe('2026-06-15');
    expect(() => formatJoinedDateDakar('invalid-date')).toThrowError(DomainError);
    expect(() =>
      buildMemberCardQrPayload({
        dahiraName: '',
        memberNumber: 'DH-001',
        fullName: 'Aliou',
        joinedAt: '2026-01-01',
      }),
    ).toThrowError(DomainError);
  });
});
