import { describe, expect, it } from 'vitest';
import { DomainError } from '../../src/domain/access-control.js';
import {
  assertCampaignCanClose,
  assertCampaignOpen,
  assertDonationAmount,
  assertDonationCanBeConfirmed,
  assertMemberActiveForDiayante,
  assertReceiptReference,
  computeDiayanteSummary,
  computeMemberDiayanteSummary,
  resolveDiayanteCause,
  validateCreateCampaignInput,
} from '../../src/domain/diayante.js';

describe('Domain: Diayante campaigns, state machine and summaries (L3-06..08, Q1, RM-07, RM-13)', () => {
  it('validates campaign creation with or without optional targetAmount', () => {
    expect(
      validateCreateCampaignInput({
        name: '  Ziar Touba 2026  ',
        description: '  Frais de déplacement  ',
        targetAmount: 100000,
      }),
    ).toEqual({
      name: 'Ziar Touba 2026',
      description: 'Frais de déplacement',
      targetAmount: 100000,
    });

    expect(validateCreateCampaignInput({ name: 'Entraide' })).toEqual({
      name: 'Entraide',
      description: null,
      targetAmount: null,
    });
  });

  it('rejects invalid campaign name or targetAmount with 400 VALIDATION_ERROR (RM-07)', () => {
    const cases = [
      { name: '', targetAmount: 50000 },
      { name: '   ', targetAmount: null },
      { name: 'Ziar 2026', targetAmount: 0 },
      { name: 'Ziar 2026', targetAmount: -5000 },
      { name: 'Ziar 2026', targetAmount: 1250.5 },
      { name: 'Ziar 2026', targetAmount: 'dix' },
    ];

    for (const input of cases) {
      try {
        validateCreateCampaignInput(input);
        expect.fail(`Expected VALIDATION_ERROR for ${JSON.stringify(input)}`);
      } catch (e) {
        const err = e as DomainError;
        expect(err.statusCode).toBe(400);
        expect(err.code).toBe('VALIDATION_ERROR');
      }
    }
  });

  it('enforces campaign open and single-closure guards', () => {
    expect(() => assertCampaignOpen('open')).not.toThrow();
    expect(() => assertCampaignCanClose('open')).not.toThrow();

    try {
      assertCampaignOpen('closed');
      expect.fail('Expected CAMPAIGN_CLOSED');
    } catch (e) {
      const err = e as DomainError;
      expect(err.statusCode).toBe(409);
      expect(err.code).toBe('CAMPAIGN_CLOSED');
    }

    try {
      assertCampaignCanClose('closed');
      expect.fail('Expected CAMPAIGN_ALREADY_CLOSED');
    } catch (e) {
      const err = e as DomainError;
      expect(err.statusCode).toBe(409);
      expect(err.code).toBe('CAMPAIGN_ALREADY_CLOSED');
    }
  });

  it('resolves donation cause from open campaign or free causeLabel, rejecting closed campaign or missing cause', () => {
    expect(
      resolveDiayanteCause({
        campaign: { id: 'c1', name: 'Ziar Touba', status: 'open' },
      }),
    ).toEqual({ campaignId: 'c1', causeLabel: 'Ziar Touba' });

    expect(
      resolveDiayanteCause({
        campaign: { id: 'c1', name: 'Ziar Touba', status: 'open' },
        causeLabel: '  Bus retour  ',
      }),
    ).toEqual({ campaignId: 'c1', causeLabel: 'Bus retour' });

    expect(
      resolveDiayanteCause({
        campaign: null,
        causeLabel: '  Entraide sociale  ',
      }),
    ).toEqual({ campaignId: null, causeLabel: 'Entraide sociale' });

    try {
      resolveDiayanteCause({
        campaign: { id: 'c1', name: 'Ziar Clos', status: 'closed' },
      });
      expect.fail('Expected CAMPAIGN_CLOSED');
    } catch (e) {
      const err = e as DomainError;
      expect(err.statusCode).toBe(409);
      expect(err.code).toBe('CAMPAIGN_CLOSED');
    }

    try {
      resolveDiayanteCause({ campaign: null, causeLabel: '   ' });
      expect.fail('Expected VALIDATION_ERROR');
    } catch (e) {
      const err = e as DomainError;
      expect(err.statusCode).toBe(400);
      expect(err.code).toBe('VALIDATION_ERROR');
    }
  });

  it('enforces donation confirmation state machine guards (pending -> confirmed only, active member, open campaign)', () => {
    expect(() =>
      assertDonationCanBeConfirmed({
        status: 'pending',
        memberStatus: 'active',
        campaignStatus: 'open',
      }),
    ).not.toThrow();

    expect(() =>
      assertDonationCanBeConfirmed({
        status: 'pending',
        memberStatus: 'active',
        campaignStatus: null,
      }),
    ).not.toThrow();

    const errorCases: Array<{
      input: Parameters<typeof assertDonationCanBeConfirmed>[0];
      statusCode: number;
      code: string;
    }> = [
      {
        input: { status: 'confirmed', memberStatus: 'active', campaignStatus: 'open' },
        statusCode: 409,
        code: 'ALREADY_CONFIRMED',
      },
      {
        input: { status: 'cancelled', memberStatus: 'active', campaignStatus: 'open' },
        statusCode: 409,
        code: 'ALREADY_CANCELLED',
      },
      {
        input: { status: 'pending', memberStatus: 'active', campaignStatus: 'closed' },
        statusCode: 409,
        code: 'CAMPAIGN_CLOSED',
      },
      {
        input: { status: 'pending', memberStatus: 'disabled', campaignStatus: 'open' },
        statusCode: 400,
        code: 'MEMBER_DISABLED',
      },
    ];

    for (const tc of errorCases) {
      try {
        assertDonationCanBeConfirmed(tc.input);
        expect.fail(`Expected ${tc.code}`);
      } catch (e) {
        const err = e as DomainError;
        expect(err.statusCode).toBe(tc.statusCode);
        expect(err.code).toBe(tc.code);
      }
    }
  });

  it('validates donation amount (RM-07), receiptReference and active member (RM-13)', () => {
    expect(assertDonationAmount(5000)).toBe(5000);
    expect(assertReceiptReference('  REC-DIA-001  ')).toBe('REC-DIA-001');
    expect(() => assertMemberActiveForDiayante('active')).not.toThrow();

    for (const badAmount of [0, -2500, 750.5, 'cinq mille']) {
      expect(() => assertDonationAmount(badAmount)).toThrowError(DomainError);
    }
    expect(() => assertReceiptReference('   ')).toThrowError(DomainError);

    try {
      assertMemberActiveForDiayante('disabled');
      expect.fail('Expected MEMBER_DISABLED');
    } catch (e) {
      const err = e as DomainError;
      expect(err.statusCode).toBe(400);
      expect(err.code).toBe('MEMBER_DISABLED');
    }
  });

  it('computes global and member Diayante summaries excluding cancelled donations from totals', () => {
    const donations = [
      { amount: 10000, status: 'confirmed' as const },
      { amount: 5000, status: 'confirmed' as const },
      { amount: 7500, status: 'pending' as const },
      { amount: 3000, status: 'cancelled' as const },
    ];

    expect(computeDiayanteSummary(donations)).toEqual({
      confirmedTotal: 15000,
      confirmedCount: 2,
      pendingTotal: 7500,
      pendingCount: 1,
      cancelledCount: 1,
    });

    expect(computeMemberDiayanteSummary(donations)).toEqual({
      confirmedTotal: 15000,
      confirmedCount: 2,
      pendingTotal: 7500,
      pendingCount: 1,
    });
  });
});
