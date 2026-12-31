import { describe, expect, it, vi } from 'vitest';
import type { NextFunction, Request, Response } from 'express';
import { DomainError } from '../../../src/domain/access-control.js';
import { createCsrfOriginGuard, errorHandler } from '../../../src/presentation/middleware.js';

function makeReq(method: string, headers: Record<string, string | undefined> = {}): Request {
  const lowerHeaders: Record<string, string | undefined> = {};
  for (const [k, v] of Object.entries(headers)) {
    lowerHeaders[k.toLowerCase()] = v;
  }
  return {
    method,
    path: '/api/v1/test',
    headers: lowerHeaders,
    get: (name: string) => lowerHeaders[name.toLowerCase()],
  } as unknown as Request;
}

describe('Presentation: CSRF Origin/Referer guard', () => {
  const guard = createCsrfOriginGuard('http://localhost:5173');

  it('allows mutating requests with exact matching Origin', () => {
    const next = vi.fn();
    guard(makeReq('POST', { Origin: 'http://localhost:5173' }), {} as Response, next as NextFunction);
    expect(next).toHaveBeenCalledWith();
  });

  it('rejects mutating requests with cross-site Origin (403 FORBIDDEN)', () => {
    const next = vi.fn();
    guard(makeReq('POST', { Origin: 'https://evil.example' }), {} as Response, next as NextFunction);
    const err = next.mock.calls[0]?.[0] as DomainError;
    expect(err).toBeInstanceOf(DomainError);
    expect(err.statusCode).toBe(403);
    expect(err.code).toBe('FORBIDDEN');
  });

  it('allows mutating requests without Origin when Referer origin matches', () => {
    const next = vi.fn();
    guard(
      makeReq('PATCH', { Referer: 'http://localhost:5173/members' }),
      {} as Response,
      next as NextFunction,
    );
    expect(next).toHaveBeenCalledWith();
  });

  it('rejects mutating requests without Origin when Referer origin does not match or is malformed', () => {
    const next1 = vi.fn();
    guard(
      makeReq('DELETE', { Referer: 'https://attacker.test/csrf.html' }),
      {} as Response,
      next1 as NextFunction,
    );
    expect(next1.mock.calls[0]?.[0]).toBeInstanceOf(DomainError);
    expect((next1.mock.calls[0]?.[0] as DomainError).statusCode).toBe(403);

    const next2 = vi.fn();
    guard(makeReq('PUT', { Referer: 'not-a-valid-url' }), {} as Response, next2 as NextFunction);
    expect(next2.mock.calls[0]?.[0]).toBeInstanceOf(DomainError);
    expect((next2.mock.calls[0]?.[0] as DomainError).statusCode).toBe(403);
  });

  it('allows mutating requests without Origin and without Referer (CLI/Supertest)', () => {
    const next = vi.fn();
    guard(makeReq('POST'), {} as Response, next as NextFunction);
    expect(next).toHaveBeenCalledWith();
  });

  it('does not block safe GET requests even with another Origin', () => {
    const next = vi.fn();
    guard(makeReq('GET', { Origin: 'https://other.example' }), {} as Response, next as NextFunction);
    expect(next).toHaveBeenCalledWith();
  });

  it('m3: rejects mutating requests with Sec-Fetch-Site: cross-site (403 FORBIDDEN)', () => {
    const next = vi.fn();
    guard(
      makeReq('POST', { 'Sec-Fetch-Site': 'cross-site' }),
      {} as Response,
      next as NextFunction,
    );
    const err = next.mock.calls[0]?.[0] as DomainError;
    expect(err).toBeInstanceOf(DomainError);
    expect(err.statusCode).toBe(403);
    expect(err.code).toBe('FORBIDDEN');

    // Safe GET with cross-site is still allowed
    const nextGet = vi.fn();
    guard(
      makeReq('GET', { 'Sec-Fetch-Site': 'cross-site' }),
      {} as Response,
      nextGet as NextFunction,
    );
    expect(nextGet).toHaveBeenCalledWith();

    // Mutating with same-origin is allowed
    const nextSame = vi.fn();
    guard(
      makeReq('POST', { 'Sec-Fetch-Site': 'same-origin', Origin: 'http://localhost:5173' }),
      {} as Response,
      nextSame as NextFunction,
    );
    expect(nextSame).toHaveBeenCalledWith();
  });
});

describe('Presentation: errorHandler JSON SyntaxError and PayloadTooLargeError handling', () => {
  it('returns 400 VALIDATION_ERROR on malformed JSON SyntaxError from express.json()', () => {
    const syntaxErr = Object.assign(new SyntaxError('Unexpected token } in JSON'), {
      status: 400,
      body: '{invalid',
    });
    const status = vi.fn().mockReturnThis();
    const json = vi.fn().mockReturnThis();
    const res = { status, json } as unknown as Response;

    errorHandler(syntaxErr, makeReq('POST'), res, vi.fn());

    expect(status).toHaveBeenCalledWith(400);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        code: 'VALIDATION_ERROR',
      }),
    );
  });

  it('m1: returns 413 INVALID_CSV on PayloadTooLargeError (status 413 or type entity.too.large)', () => {
    for (const payloadErr of [
      Object.assign(new Error('request entity too large'), { status: 413 }),
      Object.assign(new Error('request entity too large'), { type: 'entity.too.large' }),
    ]) {
      const status = vi.fn().mockReturnThis();
      const json = vi.fn().mockReturnThis();
      const res = { status, json } as unknown as Response;

      errorHandler(payloadErr, makeReq('POST'), res, vi.fn());

      expect(status).toHaveBeenCalledWith(413);
      expect(json).toHaveBeenCalledWith(
        expect.objectContaining({
          code: 'INVALID_CSV',
          message: expect.stringContaining('256 Ko'),
        }),
      );
    }
  });
});
