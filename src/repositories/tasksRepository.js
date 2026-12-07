import { randomUUID } from 'node:crypto';
import { HttpError } from '../middleware/errorHandler.js';

const columns = 'id, owner_login AS "ownerLogin", title, done, run_id AS "runId", created_at AS "createdAt"';

export function createTasksRepository(pool, ownerLogin) {
  async function query(sql, values) {
    try {
      return await pool.query(sql, values);
    } catch (error) {
      console.error('ПОДРОБНАЯ ОШИБКА БД:', error.message); // Выведет причину
      console.error(error); // Покажет стек вызовов (полезно)
      throw new HttpError(503, 'База данных недоступна.');
    }
  }
  }

  return {
    async create({ title, runId }) {
      const { rows } = await query(
        `INSERT INTO public.tasks (id, owner_login, title, run_id, created_at)
         VALUES ($1, $2, $3, $4, $5) RETURNING ${columns}`,
        [randomUUID(), ownerLogin, title, runId, new Date()],
      );
      return rows[0];
    },

    async list(runId) {
      const { rows } = await query(
        `SELECT ${columns} FROM public.tasks WHERE owner_login = $1 AND run_id = $2
         ORDER BY created_at DESC, id DESC`,
        [ownerLogin, runId],
      );
      return rows;
    },

    async get(id) {
      const { rows } = await query(
        `SELECT ${columns} FROM public.tasks WHERE owner_login = $1 AND id = $2`,
        [ownerLogin, id],
      );
      return rows[0];
    },

    async update(id, { title, done }) {
      const { rows } = await query(
        `UPDATE public.tasks SET title = COALESCE($3, title), done = COALESCE($4, done)
         WHERE owner_login = $1 AND id = $2 RETURNING ${columns}`,
        [ownerLogin, id, title ?? null, done ?? null],
      );
      return rows[0];
    },

    async remove(id) {
      const { rowCount } = await query(
        'DELETE FROM public.tasks WHERE owner_login = $1 AND id = $2',
        [ownerLogin, id],
      );
      return rowCount > 0;
    },
  };
