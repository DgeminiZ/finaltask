import { createHash, timingSafeEqual } from 'node:crypto';
import { HttpError } from './errorHandler.js';

const digest = (value) => createHash('sha256').update(value).digest();

export function authorize(apiToken) {
  const expected = digest(apiToken);
  return (req, res, next) => {
    const match = /^Bearer ([^\s]+)$/i.exec(req.get('Authorization') ?? '');
    if (!match || !timingSafeEqual(digest(match[1]), expected)) {
      return next(new HttpError(401, 'Unauthorized'));
    }
    next();
  };
}
