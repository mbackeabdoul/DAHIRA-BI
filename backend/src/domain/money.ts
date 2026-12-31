import { DomainError } from './access-control.js';

export const MAX_FCFA_AMOUNT = 2_147_483_647;

export function isValidFcfaAmount(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isSafeInteger(value) &&
    value >= 1 &&
    value <= MAX_FCFA_AMOUNT
  );
}

export function assertValidFcfaAmount(value: unknown, label = 'Le montant'): number {
  if (!isValidFcfaAmount(value)) {
    throw new DomainError(
      400,
      'VALIDATION_ERROR',
      `${label} doit être un entier strictement positif en FCFA.`,
    );
  }
  return value;
}
