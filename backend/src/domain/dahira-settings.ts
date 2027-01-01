import { DomainError } from './access-control.js';

const MIN_NAME_LENGTH = 2;
const MAX_NAME_LENGTH = 120;
const MIN_CITY_LENGTH = 2;
const MAX_CITY_LENGTH = 80;
const MAX_ADDRESS_LENGTH = 250;
const MAX_DESCRIPTION_LENGTH = 1000;

export interface DahiraSettingsInput {
  name?: string;
  city?: string;
  address?: string | null;
  description?: string | null;
}

export interface ValidatedDahiraSettingsUpdate {
  name?: string;
  city?: string;
  address?: string | null;
  description?: string | null;
}

function validateNullableText(
  value: string | null,
  maxLength: number,
  fieldLabel: string,
): string | null {
  if (value === null) {
    return null;
  }
  if (typeof value !== 'string') {
    throw new DomainError(400, 'VALIDATION_ERROR', `${fieldLabel} est invalide.`);
  }
  const trimmed = value.trim();
  if (trimmed.length === 0) {
    return null;
  }
  if (trimmed.length > maxLength) {
    throw new DomainError(
      400,
      'VALIDATION_ERROR',
      `${fieldLabel} ne doit pas dépasser ${maxLength} caractères.`,
    );
  }
  return trimmed;
}

export function validateDahiraSettingsInput(
  input: DahiraSettingsInput,
): ValidatedDahiraSettingsUpdate {
  const result: ValidatedDahiraSettingsUpdate = {};
  let hasChanges = false;

  if (input.name !== undefined) {
    if (typeof input.name !== 'string') {
      throw new DomainError(400, 'VALIDATION_ERROR', 'Le nom de la dahira est obligatoire.');
    }
    const trimmed = input.name.trim();
    if (trimmed.length < MIN_NAME_LENGTH || trimmed.length > MAX_NAME_LENGTH) {
      throw new DomainError(
        400,
        'VALIDATION_ERROR',
        `Le nom de la dahira doit contenir entre ${MIN_NAME_LENGTH} et ${MAX_NAME_LENGTH} caractères.`,
      );
    }
    result.name = trimmed;
    hasChanges = true;
  }

  if (input.city !== undefined) {
    if (typeof input.city !== 'string') {
      throw new DomainError(400, 'VALIDATION_ERROR', 'La ville de la dahira est obligatoire.');
    }
    const trimmed = input.city.trim();
    if (trimmed.length < MIN_CITY_LENGTH || trimmed.length > MAX_CITY_LENGTH) {
      throw new DomainError(
        400,
        'VALIDATION_ERROR',
        `La ville doit contenir entre ${MIN_CITY_LENGTH} et ${MAX_CITY_LENGTH} caractères.`,
      );
    }
    result.city = trimmed;
    hasChanges = true;
  }

  if (input.address !== undefined) {
    result.address = validateNullableText(input.address, MAX_ADDRESS_LENGTH, 'L’adresse');
    hasChanges = true;
  }

  if (input.description !== undefined) {
    result.description = validateNullableText(
      input.description,
      MAX_DESCRIPTION_LENGTH,
      'La description',
    );
    hasChanges = true;
  }

  if (!hasChanges) {
    throw new DomainError(400, 'VALIDATION_ERROR', 'Aucun champ de paramètre à mettre à jour.');
  }

  return result;
}
