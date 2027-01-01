import express, { type NextFunction, type Request, type Response } from 'express';
import { DomainError } from '../domain/access-control.js';
import {
  isAllowedImageMime,
  MAX_IMAGE_BYTES,
  normalizeDeclaredMime,
} from '../domain/media.js';

const rawImageParser = express.raw({
  type: () => true,
  limit: MAX_IMAGE_BYTES,
});

function isPayloadTooLargeError(err: unknown): boolean {
  if (!err || typeof err !== 'object') {
    return false;
  }
  const httpErr = err as { status?: unknown; statusCode?: unknown; type?: unknown };
  return (
    httpErr.status === 413 ||
    httpErr.statusCode === 413 ||
    httpErr.type === 'entity.too.large'
  );
}

export function imageUploadMiddleware(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  const declaredMime = normalizeDeclaredMime(req.headers['content-type']);
  if (!isAllowedImageMime(declaredMime)) {
    next(
      new DomainError(
        400,
        'INVALID_IMAGE',
        'Format d’image non autorisé. Formats acceptés : PNG, JPEG, WebP.',
      ),
    );
    return;
  }

  rawImageParser(req, res, (err: unknown) => {
    if (!err) {
      next();
      return;
    }
    if (isPayloadTooLargeError(err)) {
      next(
        new DomainError(
          413,
          'IMAGE_TOO_LARGE',
          'La taille maximale autorisée pour une image est de 512 Ko.',
        ),
      );
      return;
    }
    next(err);
  });
}
