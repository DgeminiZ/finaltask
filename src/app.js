import { fileURLToPath } from 'node:url';
import express, { Router } from 'express';
import { authorize } from './middleware/auth.js';
import { errorHandler, notFound } from './middleware/errorHandler.js';
import { createTasksRepository } from './repositories/tasksRepository.js';
import { authorRouter } from './routes/author.js';
import { tasksRouter } from './routes/tasks.js';

const publicDir = fileURLToPath(new URL('../public/', import.meta.url));

export function createApp(config, pool) {
  const app = express();
  app.enable('strict routing');
  app.enable('case sensitive routing');
  app.disable('x-powered-by');
  app.disable('etag');
  app.set('query parser', 'simple');

  app.route('/login/')
    .head(notFound)
    .get((req, res) => res.type('text/plain').send(config.ownerLogin))
    .all(notFound);

  const api = Router({ strict: true, caseSensitive: true });
  api.use((req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });
  api.use(authorize(config.apiToken));
  api.use(authorRouter(config));
  api.use(tasksRouter(createTasksRepository(pool, config.ownerLogin)));
  api.use(notFound);
  app.use('/api', api);

  app.use(express.static(publicDir));
  app.use(notFound);
  app.use(errorHandler);
  return app;
}
