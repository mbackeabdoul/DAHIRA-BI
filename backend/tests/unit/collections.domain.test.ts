import { describe, expect, it } from 'vitest';
import { DomainError } from '../../src/domain/access-control.js';
import {
  assertCollectionCanClose,
  assertCollectionOpenForPayment,
  assertMemberActiveForCollection,
  assertMemberInCollectionScope,
  computeCollectionProgress,
  computeEffectiveTargetAmount,
  computeParticipantStatus,
  validateCreateCollectionInput,
} from '../../src/domain/collections.js';

describe('Domain: Collections validation, progression and closure guards (L3-01..05, RM-07, RM-12, RM-13)', () => {
  it('validates fixed amount per member for all_active scope (Q2 valid)', () => {
    const validated = validateCreateCollectionInput({
      name: '  Collecte Magal 2026  ',
      description: '  Transport et restauration  ',
      amountPerMember: 5000,
      dueDate: '2026-08-15T00:00:00.000Z',
      isMandatory: true,
      scope: 'all_active',
    });

    expect(validated).toEqual({
      name: 'Collecte Magal 2026',
      description: 'Transport et restauration',
      targetAmount: null,
      amountPerMember: 5000,
      dueDate: new Date('2026-08-15T00:00:00.000Z'),
      isMandatory: true,
      scope: 'all_active',
      participantMemberIds: [],
    });
  });

  it('validates free collection with global targetAmount and selected participants (Q2 valid)', () => {
    const validated = validateCreateCollectionInput({
      name: 'Achat matériel sono',
      targetAmount: 50000,
      scope: 'selected',
      participantMemberIds: ['m1', 'm2', 'm1'],
    });

    expect(validated.targetAmount).toBe(50000);
    expect(validated.amountPerMember).toBeNull();
    expect(validated.isMandatory).toBe(false);
    expect(validated.scope).toBe('selected');
    expect(validated.participantMemberIds).toEqual(['m1', 'm2']);
  });

  it('rejects invalid collection creation inputs with 400 VALIDATION_ERROR (RM-07, Q2)', () => {
    const invalidInputs = [
      { name: '', amountPerMember: 5000, targetAmount: 15000 },
      { name: '   ', amountPerMember: 5000 },
      { name: 'Collecte test', amountPerMember: 0, targetAmount: null },
      { name: 'Collecte test', amountPerMember: -2000, targetAmount: null },
      { name: 'Collecte test', amountPerMember: 1500.5, targetAmount: null },
      { name: 'Collecte test', amountPerMember: 'cinq mille', targetAmount: null },
      { name: 'Collecte libre', amountPerMember: null, targetAmount: 0 },
      { name: 'Collecte libre', amountPerMember: null, targetAmount: -10000 },
      { name: 'Collecte libre', amountPerMember: null, targetAmount: 2500.25 },
      { name: 'Collecte vide', amountPerMember: null, targetAmount: null },
      { name: 'Collecte sélection vide', targetAmount: 10000, scope: 'selected', participantMemberIds: [] },
      { name: 'Collecte scope invalide', targetAmount: 10000, scope: 'everyone' },
      { name: 'Collecte date invalide', targetAmount: 10000, dueDate: 'not-a-date' },
      { name: 'Collecte booléen string', targetAmount: 10000, isMandatory: 'false' as unknown as boolean },
      { name: 'Collecte booléen nombre', targetAmount: 10000, isMandatory: 1 as unknown as boolean },
    ];

    for (const input of invalidInputs) {
      try {
        validateCreateCollectionInput(input);
        expect.fail(`Expected VALIDATION_ERROR for ${JSON.stringify(input)}`);
      } catch (error) {
        expect(error).toBeInstanceOf(DomainError);
        const err = error as DomainError;
        expect(err.statusCode).toBe(400);
        expect(err.code).toBe('VALIDATION_ERROR');
      }
    }
  });

  it('computes effectiveTargetAmount from explicit targetAmount or amountPerMember * activeParticipantsCount', () => {
    expect(
      computeEffectiveTargetAmount({
        targetAmount: null,
        amountPerMember: 5000,
        activeParticipantsCount: 3,
      }),
    ).toBe(15000);

    expect(
      computeEffectiveTargetAmount({
        targetAmount: 50000,
        amountPerMember: null,
        activeParticipantsCount: 2,
      }),
    ).toBe(50000);

    expect(
      computeEffectiveTargetAmount({
        targetAmount: 20000,
        amountPerMember: 5000,
        activeParticipantsCount: 3,
      }),
    ).toBe(20000);
  });

  it('computes participant status in fixed and free modes', () => {
    expect(computeParticipantStatus({ expectedAmount: 5000, paidAmount: 0 })).toBe('unpaid');
    expect(computeParticipantStatus({ expectedAmount: 5000, paidAmount: 3000 })).toBe('partial');
    expect(computeParticipantStatus({ expectedAmount: 5000, paidAmount: 5000 })).toBe('paid');
    expect(computeParticipantStatus({ expectedAmount: 5000, paidAmount: 7000 })).toBe('paid');
    expect(computeParticipantStatus({ expectedAmount: null, paidAmount: 0 })).toBe('unpaid');
    expect(computeParticipantStatus({ expectedAmount: null, paidAmount: 1000 })).toBe('paid');
  });

  it('computes collection progression, excludes cancelled payments, and separates disabled members', () => {
    const progress = computeCollectionProgress({
      targetAmount: null,
      amountPerMember: 5000,
      participants: [
        { memberId: 'm1', memberStatus: 'active' },
        { memberId: 'm2', memberStatus: 'active' },
        { memberId: 'm3', memberStatus: 'active' },
        { memberId: 'm4', memberStatus: 'disabled' },
      ],
      payments: [
        { memberId: 'm1', amount: 3000, status: 'active' },
        { memberId: 'm1', amount: 2000, status: 'active' },
        { memberId: 'm2', amount: 2500, status: 'active' },
        { memberId: 'm2', amount: 2500, status: 'cancelled' },
      ],
    });

    expect(progress.effectiveTargetAmount).toBe(15000);
    expect(progress.totalCollected).toBe(7500);
    expect(progress.remainingAmount).toBe(7500);
    expect(progress.progressPercent).toBe(50);
    expect(progress.summary).toEqual({
      activeParticipantsCount: 3,
      disabledParticipantsCount: 1,
      paidCount: 1,
      partialCount: 1,
      unpaidActiveCount: 1,
    });
    expect(progress.participants.find((p) => p.memberId === 'm1')).toMatchObject({
      expectedAmount: 5000,
      paidAmount: 5000,
      remainingAmount: 0,
      status: 'paid',
    });
    expect(progress.participants.find((p) => p.memberId === 'm2')).toMatchObject({
      paidAmount: 2500,
      remainingAmount: 2500,
      status: 'partial',
    });
    expect(progress.participants.find((p) => p.memberId === 'm3')).toMatchObject({
      paidAmount: 0,
      remainingAmount: 5000,
      status: 'unpaid',
    });
    expect(progress.participants.find((p) => p.memberId === 'm4')).toMatchObject({
      memberStatus: 'disabled',
      paidAmount: 0,
      status: 'unpaid',
    });
  });

  it('freezes effectiveTargetAmount and progressPercent on closed collections when a participant is later disabled (Q3)', () => {
    const progress = computeCollectionProgress({
      targetAmount: null,
      amountPerMember: 5000,
      collectionStatus: 'closed',
      participants: [
        { memberId: 'm1', memberStatus: 'active' },
        { memberId: 'm2', memberStatus: 'active' },
        { memberId: 'm3', memberStatus: 'disabled' },
      ],
      payments: [
        { memberId: 'm1', amount: 5000, status: 'active' },
        { memberId: 'm2', amount: 5000, status: 'active' },
      ],
    });

    expect(progress.effectiveTargetAmount).toBe(15000);
    expect(progress.totalCollected).toBe(10000);
    expect(progress.remainingAmount).toBe(5000);
    expect(progress.progressPercent).toBe(67);
  });

  it('enforces RM-12 / Q3 permanent closure guards on payment and double close', () => {
    expect(() => assertCollectionOpenForPayment('open')).not.toThrow();
    expect(() => assertCollectionCanClose('open')).not.toThrow();

    try {
      assertCollectionOpenForPayment('closed');
      expect.fail('Expected COLLECTION_CLOSED');
    } catch (e) {
      const err = e as DomainError;
      expect(err.statusCode).toBe(409);
      expect(err.code).toBe('COLLECTION_CLOSED');
    }

    try {
      assertCollectionCanClose('closed');
      expect.fail('Expected COLLECTION_ALREADY_CLOSED');
    } catch (e) {
      const err = e as DomainError;
      expect(err.statusCode).toBe(409);
      expect(err.code).toBe('COLLECTION_ALREADY_CLOSED');
    }
  });

  it('enforces RM-13 disabled member guard and selected scope membership guard', () => {
    expect(() => assertMemberActiveForCollection('active')).not.toThrow();
    try {
      assertMemberActiveForCollection('disabled');
      expect.fail('Expected MEMBER_DISABLED');
    } catch (e) {
      const err = e as DomainError;
      expect(err.statusCode).toBe(400);
      expect(err.code).toBe('MEMBER_DISABLED');
    }

    expect(() =>
      assertMemberInCollectionScope({
        scope: 'all_active',
        memberId: 'm99',
        participantMemberIds: new Set(),
      }),
    ).not.toThrow();
    expect(() =>
      assertMemberInCollectionScope({
        scope: 'selected',
        memberId: 'm1',
        participantMemberIds: new Set(['m1', 'm2']),
      }),
    ).not.toThrow();

    try {
      assertMemberInCollectionScope({
        scope: 'selected',
        memberId: 'm3',
        participantMemberIds: new Set(['m1', 'm2']),
      });
      expect.fail('Expected MEMBER_NOT_IN_COLLECTION');
    } catch (e) {
      const err = e as DomainError;
      expect(err.statusCode).toBe(400);
      expect(err.code).toBe('MEMBER_NOT_IN_COLLECTION');
    }
  });
});
