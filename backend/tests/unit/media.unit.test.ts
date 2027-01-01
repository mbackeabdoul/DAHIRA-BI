import { describe, expect, it } from 'vitest';
import { DomainError } from '../../src/domain/access-control.js';
import {
  ALLOWED_IMAGE_MIMES,
  detectImageMimeFromMagicBytes,
  MAX_IMAGE_BYTES,
  validateUploadedImage,
} from '../../src/domain/media.js';

function makeValidPng(size = 64): Uint8Array {
  const buf = new Uint8Array(size);
  // PNG signature: 89 50 4E 47 0D 0A 1A 0A
  buf.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 0);
  // IHDR length = 13 (00 00 00 0D) + 'IHDR' (49 48 44 52)
  buf.set([0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52], 8);
  return buf;
}

function makeValidJpeg(size = 64, marker = 0xe0): Uint8Array {
  const buf = new Uint8Array(size);
  buf.set([0xff, 0xd8, 0xff, marker, 0x00, 0x10], 0);
  return buf;
}

function makeValidWebp(size = 64): Uint8Array {
  const buf = new Uint8Array(size);
  // RIFF
  buf.set([0x52, 0x49, 0x46, 0x46], 0);
  // Little-endian RIFF chunk size = size - 8
  const riffSize = size - 8;
  buf[4] = riffSize & 0xff;
  buf[5] = (riffSize >> 8) & 0xff;
  buf[6] = (riffSize >> 16) & 0xff;
  buf[7] = (riffSize >> 24) & 0xff;
  // WEBP
  buf.set([0x57, 0x45, 0x42, 0x50], 8);
  return buf;
}

describe('Domain: Image upload binary magic bytes validation (Q4)', () => {
  it('defines MAX_IMAGE_BYTES at 512 KiB and restricts allowed MIMEs to PNG, JPEG and WebP', () => {
    expect(MAX_IMAGE_BYTES).toBe(512 * 1024);
    expect(ALLOWED_IMAGE_MIMES).toEqual(['image/png', 'image/jpeg', 'image/webp']);
  });

  it('detects and validates genuine PNG, JPEG and WebP images up to 512 KiB', () => {
    const png = makeValidPng(128);
    expect(detectImageMimeFromMagicBytes(png)).toBe('image/png');
    const validatedPng = validateUploadedImage(png, 'image/png; charset=binary');
    expect(validatedPng.mimeType).toBe('image/png');
    expect(validatedPng.sizeBytes).toBe(128);

    const jpegJfif = makeValidJpeg(128, 0xe0);
    const jpegExif = makeValidJpeg(128, 0xe1);
    const jpegDqt = makeValidJpeg(128, 0xdb);
    expect(detectImageMimeFromMagicBytes(jpegJfif)).toBe('image/jpeg');
    expect(detectImageMimeFromMagicBytes(jpegExif)).toBe('image/jpeg');
    expect(detectImageMimeFromMagicBytes(jpegDqt)).toBe('image/jpeg');
    expect(validateUploadedImage(jpegJfif, 'image/jpeg').mimeType).toBe('image/jpeg');

    const webp = makeValidWebp(MAX_IMAGE_BYTES);
    expect(detectImageMimeFromMagicBytes(webp)).toBe('image/webp');
    const validatedWebp = validateUploadedImage(webp, 'image/webp');
    expect(validatedWebp.mimeType).toBe('image/webp');
    expect(validatedWebp.sizeBytes).toBe(MAX_IMAGE_BYTES);
  });

  it('rejects empty buffers with 400 INVALID_IMAGE', () => {
    for (const empty of [new Uint8Array(0), null, undefined]) {
      try {
        validateUploadedImage(empty, 'image/png');
        expect.fail('Expected INVALID_IMAGE');
      } catch (e) {
        const err = e as DomainError;
        expect(err.statusCode).toBe(400);
        expect(err.code).toBe('INVALID_IMAGE');
      }
    }
  });

  it('rejects images exceeding 512 KiB with 413 IMAGE_TOO_LARGE', () => {
    const tooLargePng = makeValidPng(MAX_IMAGE_BYTES + 1);
    try {
      validateUploadedImage(tooLargePng, 'image/png');
      expect.fail('Expected IMAGE_TOO_LARGE');
    } catch (e) {
      const err = e as DomainError;
      expect(err.statusCode).toBe(413);
      expect(err.code).toBe('IMAGE_TOO_LARGE');
    }
  });

  it('strictly rejects SVG, XML, HTML, PDF, plain text and script payloads with 400 INVALID_IMAGE', () => {
    const encoder = new TextEncoder();
    const maliciousCases: Array<{ bytes: Uint8Array; mime: string }> = [
      {
        bytes: encoder.encode('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'),
        mime: 'image/svg+xml',
      },
      {
        bytes: encoder.encode('<?xml version="1.0"?><svg></svg>'),
        mime: 'image/png',
      },
      {
        bytes: encoder.encode('<!DOCTYPE html><html><script>alert(1)</script></html>'),
        mime: 'image/jpeg',
      },
      {
        bytes: encoder.encode('%PDF-1.7 fake document content'),
        mime: 'application/pdf',
      },
      {
        bytes: encoder.encode('Just plain text disguised as png'),
        mime: 'image/png',
      },
    ];

    for (const testCase of maliciousCases) {
      expect(detectImageMimeFromMagicBytes(testCase.bytes)).toBeNull();
      try {
        validateUploadedImage(testCase.bytes, testCase.mime);
        expect.fail(`Expected INVALID_IMAGE for ${testCase.mime}`);
      } catch (e) {
        const err = e as DomainError;
        expect(err.statusCode).toBe(400);
        expect(err.code).toBe('INVALID_IMAGE');
      }
    }
  });

  it('rejects polyglot payloads containing embedded <svg> or <script> tags even with PNG header', () => {
    const encoder = new TextEncoder();
    const pngWithScript = makeValidPng(96);
    pngWithScript.set(encoder.encode('<script>alert(1)</script>'), 32);
    expect(detectImageMimeFromMagicBytes(pngWithScript)).toBeNull();
    expect(() => validateUploadedImage(pngWithScript, 'image/png')).toThrowError(DomainError);

    const pngWithoutIhdr = new Uint8Array(32);
    pngWithoutIhdr.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 0);
    expect(detectImageMimeFromMagicBytes(pngWithoutIhdr)).toBeNull();
  });

  it('rejects MIME/magic-bytes mismatch (e.g. JPEG uploaded as image/png) with 400 INVALID_IMAGE', () => {
    const jpeg = makeValidJpeg(64);
    try {
      validateUploadedImage(jpeg, 'image/png');
      expect.fail('Expected INVALID_IMAGE for mismatch');
    } catch (e) {
      const err = e as DomainError;
      expect(err.statusCode).toBe(400);
      expect(err.code).toBe('INVALID_IMAGE');
    }

    const png = makeValidPng(64);
    expect(() => validateUploadedImage(png, 'image/webp')).toThrowError(DomainError);
    expect(() => validateUploadedImage(png, undefined)).toThrowError(DomainError);
  });

  it('rejects malformed WebP with corrupted RIFF size', () => {
    const badWebp = makeValidWebp(32);
    // Overwrite RIFF size to 0x00FFFFFF (exceeds buffer length)
    badWebp.set([0xff, 0xff, 0xff, 0x00], 4);
    expect(detectImageMimeFromMagicBytes(badWebp)).toBeNull();
  });

  it('accepts genuine JPEG/PNG containing legitimate Adobe XMP <?xml metadata while still rejecting leading <?xml streams', () => {
    const encoder = new TextEncoder();
    const xmpPacket =
      'http://ns.adobe.com/xap/1.0/\0<?xpacket begin="" id="W5M0MpCehiHzreSzNTczkc9d"?><?xml version="1.0" encoding="UTF-8"?><x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF></rdf:RDF></x:xmpmeta>';
    const xmpBytes = encoder.encode(xmpPacket);
    const jpegWithXmp = makeValidJpeg(64 + xmpBytes.length, 0xe1);
    jpegWithXmp.set(xmpBytes, 16);

    expect(detectImageMimeFromMagicBytes(jpegWithXmp)).toBe('image/jpeg');
    const validated = validateUploadedImage(jpegWithXmp, 'image/jpeg');
    expect(validated.mimeType).toBe('image/jpeg');
    expect(validated.sizeBytes).toBe(jpegWithXmp.length);

    // Leading XML declaration without valid image signature must remain rejected
    const leadingXml = encoder.encode('  <?xml version="1.0"?><metadata/>');
    expect(detectImageMimeFromMagicBytes(leadingXml)).toBeNull();
    expect(() => validateUploadedImage(leadingXml, 'image/jpeg')).toThrowError(DomainError);
  });

  it('rejects polyglot images containing <script> or <svg> beyond the first 64 KiB (up to 512 KiB) with 400 INVALID_IMAGE', () => {
    const encoder = new TextEncoder();
    const largePolyglot = makeValidPng(80 * 1024);
    const payload = encoder.encode('<script>alert("late-polyglot")</script>');
    largePolyglot.set(payload, 70 * 1024);

    expect(detectImageMimeFromMagicBytes(largePolyglot)).toBeNull();
    try {
      validateUploadedImage(largePolyglot, 'image/png');
      expect.fail('Expected INVALID_IMAGE for polyglot past 64 KiB');
    } catch (e) {
      const err = e as DomainError;
      expect(err.statusCode).toBe(400);
      expect(err.code).toBe('INVALID_IMAGE');
    }
  });
});
