import { DomainError } from './access-control.js';

export interface MemberCardInput {
  memberId?: string;
  dahiraName: string;
  dahiraCity: string;
  fullName: string;
  memberNumber: string;
  joinedAt: Date | string;
  status: 'active' | 'disabled';
  hasPhoto?: boolean;
  photoUpdatedAt?: Date | string | null;
  dahiraHasLogo?: boolean;
  dahiraLogoUpdatedAt?: Date | string | null;
}

export interface MemberCardQrData {
  v: 1;
  dahira: string;
  memberNumber: string;
  fullName: string;
  joinedAt: string;
}

export interface MemberCardDto {
  memberId?: string;
  dahiraName: string;
  dahiraCity: string;
  fullName: string;
  memberNumber: string;
  joinedAt: string;
  status: 'active';
  qrPayload: string;
  hasPhoto?: boolean;
  photoUpdatedAt?: string | null;
  dahiraHasLogo?: boolean;
  dahiraLogoUpdatedAt?: string | null;
}

const ALLOWED_QR_KEYS = new Set<string>([
  'v',
  'dahira',
  'memberNumber',
  'fullName',
  'joinedAt',
]);

const dakarDateFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Africa/Dakar',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

export function assertMemberCanReceiveCard(status: 'active' | 'disabled'): void {
  if (status !== 'active') {
    throw new DomainError(
      400,
      'MEMBER_DISABLED',
      'La carte de membre est bloquée pour un compte désactivé.',
    );
  }
}

export function formatJoinedDateDakar(joinedAt: Date | string): string {
  const date = joinedAt instanceof Date ? joinedAt : new Date(joinedAt);
  if (Number.isNaN(date.getTime())) {
    throw new DomainError(400, 'VALIDATION_ERROR', 'La date d’adhésion est invalide.');
  }
  const parts = dakarDateFormatter.formatToParts(date);
  const year = parts.find((p) => p.type === 'year')!.value;
  const month = parts.find((p) => p.type === 'month')!.value;
  const day = parts.find((p) => p.type === 'day')!.value;
  return `${year}-${month}-${day}`;
}

export function assertQrPayloadSafe(qrPayload: string): MemberCardQrData {
  let parsed: unknown;
  try {
    parsed = JSON.parse(qrPayload);
  } catch {
    throw new DomainError(500, 'INTERNAL_ERROR', 'Payload QR invalide.');
  }

  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    throw new DomainError(500, 'INTERNAL_ERROR', 'Structure de payload QR invalide.');
  }

  const record = parsed as Record<string, unknown>;
  const keys = Object.keys(record);
  if (keys.length !== ALLOWED_QR_KEYS.size || !keys.every((k) => ALLOWED_QR_KEYS.has(k))) {
    throw new DomainError(
      500,
      'INTERNAL_ERROR',
      'Le payload QR contient des champs non autorisés.',
    );
  }

  if (
    record.v !== 1 ||
    typeof record.dahira !== 'string' ||
    !record.dahira.trim() ||
    typeof record.memberNumber !== 'string' ||
    !record.memberNumber.trim() ||
    typeof record.fullName !== 'string' ||
    !record.fullName.trim() ||
    typeof record.joinedAt !== 'string' ||
    !/^\d{4}-\d{2}-\d{2}$/.test(record.joinedAt)
  ) {
    throw new DomainError(500, 'INTERNAL_ERROR', 'Champs obligatoires du payload QR invalides.');
  }

  return {
    v: 1,
    dahira: record.dahira,
    memberNumber: record.memberNumber,
    fullName: record.fullName,
    joinedAt: record.joinedAt,
  };
}

export function buildMemberCardQrPayload(data: {
  dahiraName: string;
  memberNumber: string;
  fullName: string;
  joinedAt: Date | string;
}): string {
  const dahira = data.dahiraName.trim();
  const memberNumber = data.memberNumber.trim();
  const fullName = data.fullName.trim();
  if (!dahira || !memberNumber || !fullName) {
    throw new DomainError(
      400,
      'VALIDATION_ERROR',
      'Les informations d’identification de la carte de membre sont incomplètes.',
    );
  }

  const joinedAt = formatJoinedDateDakar(data.joinedAt);
  const payload = JSON.stringify({
    v: 1,
    dahira,
    memberNumber,
    fullName,
    joinedAt,
  } satisfies MemberCardQrData);

  assertQrPayloadSafe(payload);
  return payload;
}

function normalizeOptionalIsoTimestamp(
  value: Date | string | null | undefined,
): string | null | undefined {
  if (value === undefined) return undefined;
  if (value === null) return null;
  if (value instanceof Date) return value.toISOString();
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export function buildMemberCard(input: MemberCardInput): MemberCardDto {
  assertMemberCanReceiveCard(input.status);
  const dahiraName = input.dahiraName.trim();
  const dahiraCity = input.dahiraCity.trim();
  const fullName = input.fullName.trim();
  const memberNumber = input.memberNumber.trim();
  const joinedAt = formatJoinedDateDakar(input.joinedAt);
  const qrPayload = buildMemberCardQrPayload({
    dahiraName,
    memberNumber,
    fullName,
    joinedAt,
  });

  const card: MemberCardDto = {
    dahiraName,
    dahiraCity,
    fullName,
    memberNumber,
    joinedAt,
    status: 'active',
    qrPayload,
  };

  if (input.memberId !== undefined) {
    card.memberId = input.memberId;
  }
  if (input.hasPhoto !== undefined) {
    card.hasPhoto = input.hasPhoto;
  }
  const photoUpdatedAt = normalizeOptionalIsoTimestamp(input.photoUpdatedAt);
  if (photoUpdatedAt !== undefined) {
    card.photoUpdatedAt = photoUpdatedAt;
  }
  if (input.dahiraHasLogo !== undefined) {
    card.dahiraHasLogo = input.dahiraHasLogo;
  }
  const dahiraLogoUpdatedAt = normalizeOptionalIsoTimestamp(input.dahiraLogoUpdatedAt);
  if (dahiraLogoUpdatedAt !== undefined) {
    card.dahiraLogoUpdatedAt = dahiraLogoUpdatedAt;
  }

  return card;
}
