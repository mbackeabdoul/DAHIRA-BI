import { DomainError } from './access-control.js';
import { isValidPhone, normalizePhone } from './phone.js';

export const MAX_CSV_ROWS = 500;
export const MAX_CSV_FULL_NAME_LENGTH = 150;

export const CSV_TEMPLATE_CONTENT =
  'nom_complet,telephone,date_adhesion\nAminata Diallo,771234567,2026-01-15\n';

export type CsvRowErrorCode =
  | 'EMPTY_FULL_NAME'
  | 'INVALID_FULL_NAME'
  | 'INVALID_PHONE'
  | 'INVALID_JOINED_AT'
  | 'DUPLICATE_IN_FILE'
  | 'PHONE_ALREADY_EXISTS';

export interface CsvRowError {
  code: CsvRowErrorCode;
  message: string;
}

export interface CsvPreviewRow {
  rowNumber: number;
  fullName: string;
  phone: string;
  normalizedPhone: string | null;
  joinedAt: Date | null;
  status: 'valid' | 'error';
  errors: CsvRowError[];
}

export interface CsvPreviewResult {
  summary: {
    totalRows: number;
    validCount: number;
    errorCount: number;
  };
  rows: CsvPreviewRow[];
}

function detectDelimiter(headerLine: string): ',' | ';' {
  let commaCount = 0;
  let semicolonCount = 0;
  let inQuotes = false;

  for (let i = 0; i < headerLine.length; i++) {
    const ch = headerLine[i];
    if (ch === '"') {
      if (inQuotes && headerLine[i + 1] === '"') {
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (!inQuotes) {
      if (ch === ',') commaCount += 1;
      else if (ch === ';') semicolonCount += 1;
    }
  }

  return semicolonCount > commaCount ? ';' : ',';
}

function parseRfc4180Rows(content: string, delimiter: ',' | ';'): string[][] {
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentField = '';
  let inQuotes = false;
  let fieldStarted = false;

  for (let i = 0; i < content.length; i++) {
    const ch = content[i]!;

    if (inQuotes) {
      if (ch === '"') {
        if (content[i + 1] === '"') {
          currentField += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        currentField += ch;
      }
      continue;
    }

    if (ch === '"' && !fieldStarted) {
      inQuotes = true;
      fieldStarted = true;
      continue;
    }

    if (ch === delimiter) {
      currentRow.push(currentField);
      currentField = '';
      fieldStarted = false;
      continue;
    }

    if (ch === '\r' || ch === '\n') {
      if (ch === '\r' && content[i + 1] === '\n') {
        i += 1;
      }
      currentRow.push(currentField);
      rows.push(currentRow);
      currentRow = [];
      currentField = '';
      fieldStarted = false;
      continue;
    }

    currentField += ch;
    fieldStarted = true;
  }

  if (inQuotes) {
    throw new DomainError(
      400,
      'INVALID_CSV',
      'Fichier CSV mal formé : guillemet non fermé.',
    );
  }

  if (fieldStarted || currentRow.length > 0) {
    currentRow.push(currentField);
    rows.push(currentRow);
  }

  return rows;
}

function isValidCalendarDate(year: number, month: number, day: number): boolean {
  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }
  const d = new Date(Date.UTC(year, month - 1, day));
  return (
    d.getUTCFullYear() === year &&
    d.getUTCMonth() === month - 1 &&
    d.getUTCDate() === day
  );
}

function parseJoinedAtValue(raw: string): Date | null {
  const trimmed = raw.trim();
  const dateOnlyMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (dateOnlyMatch) {
    const year = Number.parseInt(dateOnlyMatch[1]!, 10);
    const month = Number.parseInt(dateOnlyMatch[2]!, 10);
    const day = Number.parseInt(dateOnlyMatch[3]!, 10);
    if (isValidCalendarDate(year, month, day)) {
      return new Date(Date.UTC(year, month - 1, day));
    }
    return null;
  }

  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})T/.exec(trimmed);
  if (isoMatch) {
    const year = Number.parseInt(isoMatch[1]!, 10);
    const month = Number.parseInt(isoMatch[2]!, 10);
    const day = Number.parseInt(isoMatch[3]!, 10);
    if (!isValidCalendarDate(year, month, day)) {
      return null;
    }
    const parsed = new Date(trimmed);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed;
    }
  }

  return null;
}

export function parseAndValidateMembersCsv(
  rawContent: unknown,
  existingPhones: ReadonlySet<string> = new Set(),
): CsvPreviewResult {
  if (typeof rawContent !== 'string') {
    throw new DomainError(400, 'INVALID_CSV', 'Le contenu CSV est obligatoire.');
  }

  // Reject binary/control characters (allow tab \x09, LF \x0A, CR \x0D)
  if (/[\x00-\x08\x0B\x0C\x0E-\x1F\uFFFD]/.test(rawContent)) {
    throw new DomainError(
      400,
      'INVALID_CSV',
      'Le fichier fourni n’est pas un fichier CSV texte UTF-8 valide.',
    );
  }

  const withoutBom = rawContent.startsWith('\uFEFF') ? rawContent.slice(1) : rawContent;
  if (!withoutBom.trim()) {
    throw new DomainError(400, 'INVALID_CSV', 'Le fichier CSV est vide.');
  }

  const firstLineBreak = withoutBom.search(/\r|\n/);
  const headerSample = firstLineBreak === -1 ? withoutBom : withoutBom.slice(0, firstLineBreak);
  const delimiter = detectDelimiter(headerSample);

  const parsedRows = parseRfc4180Rows(withoutBom, delimiter);
  const nonEmptyRows: Array<{ csvLineNumber: number; cells: string[] }> = [];

  for (let idx = 0; idx < parsedRows.length; idx++) {
    const cells = parsedRows[idx]!;
    const isBlank = cells.every((cell) => cell.trim() === '');
    if (!isBlank) {
      nonEmptyRows.push({ csvLineNumber: idx + 1, cells });
    }
  }

  if (nonEmptyRows.length === 0) {
    throw new DomainError(400, 'INVALID_CSV', 'Le fichier CSV ne contient aucun en-tête.');
  }

  const headerRow = nonEmptyRows[0]!.cells.map((h) => h.trim().toLowerCase());
  const fullNameCol = headerRow.indexOf('nom_complet');
  const phoneCol = headerRow.indexOf('telephone');
  const joinedAtCol = headerRow.indexOf('date_adhesion');

  if (fullNameCol === -1 || phoneCol === -1) {
    throw new DomainError(
      400,
      'INVALID_CSV',
      'Colonnes obligatoires manquantes : nom_complet et telephone sont requis.',
    );
  }

  const dataRows = nonEmptyRows.slice(1);
  if (dataRows.length > MAX_CSV_ROWS) {
    throw new DomainError(
      400,
      'INVALID_CSV',
      `Le fichier CSV dépasse la limite maximale de ${MAX_CSV_ROWS} lignes.`,
    );
  }

  const seenPhones = new Set<string>();
  const rows: CsvPreviewRow[] = [];
  let validCount = 0;
  let errorCount = 0;

  for (const row of dataRows) {
    const rawNameCell = row.cells[fullNameCol] ?? '';
    const rawName = rawNameCell.trim();
    const rawPhone = (row.cells[phoneCol] ?? '').trim();
    const rawJoinedAt = joinedAtCol !== -1 ? (row.cells[joinedAtCol] ?? '').trim() : '';

    const errors: CsvRowError[] = [];

    if (!rawName) {
      errors.push({
        code: 'EMPTY_FULL_NAME',
        message: 'Le nom complet est obligatoire.',
      });
    } else if (rawName.length > MAX_CSV_FULL_NAME_LENGTH) {
      errors.push({
        code: 'INVALID_FULL_NAME',
        message: `Le nom complet ne peut pas dépasser ${MAX_CSV_FULL_NAME_LENGTH} caractères.`,
      });
    } else if (/[\r\n\t\x00-\x1F\x7F]/.test(rawNameCell)) {
      errors.push({
        code: 'INVALID_FULL_NAME',
        message: 'Le nom complet contient des caractères de contrôle non autorisés.',
      });
    }

    let normalizedPhone: string | null = null;
    if (!rawPhone || !isValidPhone(rawPhone)) {
      errors.push({
        code: 'INVALID_PHONE',
        message: 'Numéro de téléphone invalide.',
      });
    } else {
      normalizedPhone = normalizePhone(rawPhone);
    }

    let joinedAt: Date | null = null;
    if (rawJoinedAt) {
      const parsedDate = parseJoinedAtValue(rawJoinedAt);
      if (!parsedDate) {
        errors.push({
          code: 'INVALID_JOINED_AT',
          message: 'Date d’adhésion invalide (format attendu : AAAA-MM-JJ).',
        });
      } else {
        joinedAt = parsedDate;
      }
    }

    if (normalizedPhone) {
      if (existingPhones.has(normalizedPhone)) {
        errors.push({
          code: 'PHONE_ALREADY_EXISTS',
          message: 'Ce numéro de téléphone est déjà associé à un compte.',
        });
      } else if (seenPhones.has(normalizedPhone)) {
        errors.push({
          code: 'DUPLICATE_IN_FILE',
          message: 'Numéro de téléphone en doublon dans le fichier CSV.',
        });
      } else if (errors.length === 0) {
        seenPhones.add(normalizedPhone);
      }
    }

    const status = errors.length === 0 ? 'valid' : 'error';
    if (status === 'valid') validCount += 1;
    else errorCount += 1;

    rows.push({
      rowNumber: row.csvLineNumber,
      fullName: rawName,
      phone: rawPhone,
      normalizedPhone,
      joinedAt,
      status,
      errors,
    });
  }

  return {
    summary: {
      totalRows: rows.length,
      validCount,
      errorCount,
    },
    rows,
  };
}
