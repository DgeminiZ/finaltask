import { Router } from 'express';
import { notFound } from '../middleware/errorHandler.js';

export function authorRouter({ ownerLogin, ownerFullName }) {
  const router = Router({ strict: true, caseSensitive: true });
  router.route('/author/')
    .head(notFound)
    .get((req, res) => res.json({ login: ownerLogin, fullName: ownerFullName }))
    .all(notFound);
  return router;
}
