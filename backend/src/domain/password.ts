import crypto from 'node:crypto';

// Alphabet sans caractères ambigus (0/O, 1/l/I) pour lecture facile sur mobile
const TEMP_PASSWORD_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
const TEMP_PASSWORD_LENGTH = 12;

export function generateTemporaryPassword(): string {
  const bytes = crypto.randomBytes(TEMP_PASSWORD_LENGTH);
  let chars = '';
  for (let i = 0; i < TEMP_PASSWORD_LENGTH; i++) {
    const idx = bytes[i]! % TEMP_PASSWORD_ALPHABET.length;
    chars += TEMP_PASSWORD_ALPHABET[idx];
  }
  return `${chars.slice(0, 4)}-${chars.slice(4, 8)}-${chars.slice(8, 12)}`;
}

export function validateNewPassword(password: string): { valid: boolean; reason?: string } {
  if (typeof password !== 'string' || password.trim().length < 8) {
    return {
      valid: false,
      reason: 'Le mot de passe doit contenir au moins 8 caractères.',
    };
  }
  if (password.length > 128) {
    return {
      valid: false,
      reason: 'Le mot de passe ne doit pas dépasser 128 caractères.',
    };
  }
  return { valid: true };
}
