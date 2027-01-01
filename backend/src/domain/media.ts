import { DomainError } from './access-control.js';

export const MAX_IMAGE_BYTES = 512 * 1024;

export const ALLOWED_IMAGE_MIMES = ['image/png', 'image/jpeg', 'image/webp'] as const;
export type AllowedImageMime = (typeof ALLOWED_IMAGE_MIMES)[number];

const ALLOWED_IMAGE_MIME_SET = new Set<string>(ALLOWED_IMAGE_MIMES);

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] as const;
const PNG_IHDR = [0x49, 0x48, 0x44, 0x52] as const;
const RIFF_TAG = [0x52, 0x49, 0x46, 0x46] as const;
const WEBP_TAG = [0x57, 0x45, 0x42, 0x50] as const;

const FORBIDDEN_MARKUP_PATTERN =
  /<(?:svg[\s>/]|script[\s>/]|html[\s>/]|!doctype\b)/i;

const LEADING_XML_PATTERN = /^\s*<\?xml\b/i;

export interface ValidatedImage {
  bytes: Uint8Array;
  mimeType: AllowedImageMime;
  sizeBytes: number;
}

export function normalizeDeclaredMime(
  contentType: string | undefined | null,
): string | null {
  if (typeof contentType !== 'string') {
    return null;
  }
  const base = contentType.split(';')[0]?.trim().toLowerCase() ?? '';
  return base.length > 0 ? base : null;
}

export function isAllowedImageMime(
  mime: string | null | undefined,
): mime is AllowedImageMime {
  return typeof mime === 'string' && ALLOWED_IMAGE_MIME_SET.has(mime);
}

function matchesBytesAt(
  bytes: Uint8Array,
  offset: number,
  expected: readonly number[],
): boolean {
  if (bytes.length < offset + expected.length) {
    return false;
  }
  for (let i = 0; i < expected.length; i += 1) {
    if (bytes[offset + i] !== expected[i]) {
      return false;
    }
  }
  return true;
}

function bytesToPrintableAscii(bytes: Uint8Array): string {
  const normalized = new Uint8Array(bytes.length);
  for (let i = 0; i < bytes.length; i += 1) {
    const byte = bytes[i] ?? 0;
    normalized[i] = byte >= 0x20 && byte <= 0x7e ? byte : 0x20;
  }
  return new TextDecoder('latin1').decode(normalized);
}

function containsForbiddenMarkup(bytes: Uint8Array): boolean {
  const head = bytesToPrintableAscii(bytes.subarray(0, Math.min(bytes.length, 256)));
  if (LEADING_XML_PATTERN.test(head)) {
    return true;
  }
  const fullText = bytesToPrintableAscii(bytes);
  return FORBIDDEN_MARKUP_PATTERN.test(fullText);
}

function isPngSignature(bytes: Uint8Array): boolean {
  if (bytes.length < 24) {
    return false;
  }
  return matchesBytesAt(bytes, 0, PNG_SIGNATURE) && matchesBytesAt(bytes, 12, PNG_IHDR);
}

function isJpegSignature(bytes: Uint8Array): boolean {
  if (bytes.length < 4) {
    return false;
  }
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes[2] !== 0xff) {
    return false;
  }
  const marker = bytes[3];
  if (marker === undefined) {
    return false;
  }
  return (
    (marker >= 0xe0 && marker <= 0xef) ||
    marker === 0xdb ||
    (marker >= 0xc0 && marker <= 0xc2)
  );
}

function isWebpSignature(bytes: Uint8Array): boolean {
  if (bytes.length < 12) {
    return false;
  }
  if (!matchesBytesAt(bytes, 0, RIFF_TAG) || !matchesBytesAt(bytes, 8, WEBP_TAG)) {
    return false;
  }
  const b4 = bytes[4] ?? 0;
  const b5 = bytes[5] ?? 0;
  const b6 = bytes[6] ?? 0;
  const b7 = bytes[7] ?? 0;
  const riffSize = (b4 | (b5 << 8) | (b6 << 16) | (b7 << 24)) >>> 0;
  return riffSize >= 4 && riffSize + 8 <= bytes.length;
}

export function detectImageMimeFromMagicBytes(bytes: Uint8Array): AllowedImageMime | null {
  if (bytes.length === 0 || containsForbiddenMarkup(bytes)) {
    return null;
  }
  if (isPngSignature(bytes)) {
    return 'image/png';
  }
  if (isJpegSignature(bytes)) {
    return 'image/jpeg';
  }
  if (isWebpSignature(bytes)) {
    return 'image/webp';
  }
  return null;
}

export function validateUploadedImage(
  bytes: Uint8Array | null | undefined,
  declaredContentType: string | undefined | null,
): ValidatedImage {
  if (!(bytes instanceof Uint8Array) || bytes.length === 0) {
    throw new DomainError(400, 'INVALID_IMAGE', 'Le fichier image est vide ou invalide.');
  }

  if (bytes.length > MAX_IMAGE_BYTES) {
    throw new DomainError(
      413,
      'IMAGE_TOO_LARGE',
      'La taille maximale autorisée pour une image est de 512 Ko.',
    );
  }

  const declaredMime = normalizeDeclaredMime(declaredContentType);
  if (!isAllowedImageMime(declaredMime)) {
    throw new DomainError(
      400,
      'INVALID_IMAGE',
      'Format d’image non autorisé. Formats acceptés : PNG, JPEG, WebP.',
    );
  }

  const detectedMime = detectImageMimeFromMagicBytes(bytes);
  if (!detectedMime) {
    throw new DomainError(
      400,
      'INVALID_IMAGE',
      'La signature binaire du fichier ne correspond pas à une image valide.',
    );
  }

  if (detectedMime !== declaredMime) {
    throw new DomainError(
      400,
      'INVALID_IMAGE',
      'Le type MIME déclaré ne correspond pas au contenu réel du fichier.',
    );
  }

  return {
    bytes,
    mimeType: detectedMime,
    sizeBytes: bytes.length,
  };
}
