import { json, Router } from 'express';
import { HttpError, notFound } from '../middleware/errorHandler.js';
import { taskChanges, taskId, taskInput, taskRunId } from '../middleware/validation.js';

function requireTask(task) {
  if (!task) throw new HttpError(404, 'Задача не найдена.');
  return task;
}

export function tasksRouter(repository) {
  const router = Router({ strict: true, caseSensitive: true });
  const parseJson = json();
  router.param('id', taskId);

  router.route('/tasks/')
    .head(notFound)
    .get(async (req, res) => res.json(await repository.list(taskRunId(req.query))))
    .post(parseJson, async (req, res) => res.status(201).json(await repository.create(taskInput(req.body))))
    .all(notFound);

  router.route('/tasks/:id/')
    .head(notFound)
    .get(async (req, res) => res.json(requireTask(await repository.get(req.params.id))))
    .patch(parseJson, async (req, res) => {
      res.json(requireTask(await repository.update(req.params.id, taskChanges(req.body))));
    })
    .delete(async (req, res) => {
      requireTask(await repository.remove(req.params.id));
      res.status(204).end();
    })
    .all(notFound);

  return router;
}
