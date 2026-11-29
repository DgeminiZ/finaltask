import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { once } from 'node:events';
import { createServer } from 'node:net';
import { after, before, describe, test } from 'node:test';
import dotenv from 'dotenv';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { createPool } from '../src/db.js';

dotenv.config({ quiet: true });
const ownerLogin = `test-${randomUUID()}`;
const otherLogin = `${ownerLogin}-other`;
const config = { ownerLogin, ownerFullName: 'Тестовый автор', apiToken: randomUUID() };
const tasksPath = '/api/tasks/';
const authorPath = '/api/author/';
const json = /application\/json/;
const taskPath = (id) => `${tasksPath}${id}/`;
const authenticated = (agent, method, path) =>
  agent[method](path).set('Authorization', `Bearer ${config.apiToken}`);
const badRequest = (response) => {
  assert.deepEqual(Object.keys(response.body), ['error']);
  assert.equal(typeof response.body.error, 'string');
};

const appWithoutDatabase = request(createApp(config));

test('публичный логин и авторизованные сведения об авторе', async () => {
  await appWithoutDatabase.get('/login/').expect('Content-Type', /text\/plain/).expect(200, ownerLogin);
  await authenticated(appWithoutDatabase, 'get', authorPath)
    .expect('Content-Type', json).expect(200, { login: ownerLogin, fullName: config.ownerFullName });
});

test('отсутствующий и неверный токены, включая запрос с повреждённым JSON', async () => {
  const unauthorized = { error: 'Unauthorized' };
  await appWithoutDatabase.get(authorPath).expect('Content-Type', json).expect(401, unauthorized);
  await appWithoutDatabase.get(tasksPath).set('Authorization', 'Bearer invalid').expect(401, unauthorized);
  await appWithoutDatabase.post(tasksPath).type('json').send('{').expect(401, unauthorized);
  await appWithoutDatabase.get('/api/unknown/').expect(401, unauthorized);
});

test('маршруты соблюдают HTTP-методы и завершающие слеши', async () => {
  await appWithoutDatabase.get('/login').expect(404);
  await appWithoutDatabase.head('/login/').expect(404);
  for (const path of [authorPath, tasksPath, taskPath(randomUUID())]) {
    await authenticated(appWithoutDatabase, 'get', path.slice(0, -1)).expect('Content-Type', json).expect(404);
    await authenticated(appWithoutDatabase, 'head', path).expect(404);
    await authenticated(appWithoutDatabase, 'options', path).expect('Content-Type', json).expect(404).expect(badRequest);
  }
  for (const method of ['patch', 'delete']) {
    await authenticated(appWithoutDatabase, method, taskPath(randomUUID()).slice(0, -1)).expect(404);
  }
  await authenticated(appWithoutDatabase, 'post', '/api/tasks').expect(404);
});

test('некорректные UUID, отсутствующие и повторяющиеся runId', async () => {
  for (const method of ['get', 'patch', 'delete']) {
    await authenticated(appWithoutDatabase, method, taskPath('bad-id')).expect('Content-Type', json).expect(400).expect(badRequest);
  }
  for (const suffix of ['', '?runId=', '?runId=%21', '?runId=x%0A', '?runId=x&runId=y', '?runId%5B%5D=x', `?runId=${'x'.repeat(65)}`]) {
    await authenticated(appWithoutDatabase, 'get', tasksPath + suffix).expect('Content-Type', json).expect(400).expect(badRequest);
  }
});

test('POST отклоняет отсутствующие поля, неверные типы и повреждённый JSON', async () => {
  const bodies = [
    '{}', '[]', 'null', 'true', '12', '"title"', '{',
    { title: 'Задача' }, { runId: 'manual' },
    { title: '   ', runId: 'manual' }, { title: 'x'.repeat(201), runId: 'manual' },
    { title: 42, runId: 'manual' }, { title: 'Задача', runId: 12 },
    { title: 'Задача', runId: 'a.b' }, { title: 'Задача', runId: 'x'.repeat(65) },
    { title: 'Задача', runId: 'manual', done: false },
  ];
  for (const body of bodies) {
    await authenticated(appWithoutDatabase, 'post', tasksPath).type('json').send(body)
      .expect('Content-Type', json).expect(400).expect(badRequest);
  }
  await authenticated(appWithoutDatabase, 'post', tasksPath).expect(400).expect(badRequest);
});

test('PATCH отклоняет пустые объекты, лишние поля и неверные типы', async () => {
  const path = taskPath(randomUUID());
  for (const body of ['{', 'null', '[]', {}, { runId: 'manual' }, { title: false }, { title: ' ' },
    ...[0, 1, 'true', 'false', null].map((done) => ({ done }))]) {
    await authenticated(appWithoutDatabase, 'patch', path).type('json').send(body)
      .expect('Content-Type', json).expect(400).expect(badRequest);
  }
});

test('недоступность PostgreSQL возвращает 503 без внутренних сведений', async () => {
  // Сервер TCP принимает соединение, но разрывает его без ответа PostgreSQL.
  const endpoint = createServer((socket) => socket.destroy());
  endpoint.listen(0, '127.0.0.1');
  await once(endpoint, 'listening');
  const offlinePool = createPool(`postgresql://127.0.0.1:${endpoint.address().port}/todo_test`);
  try {
    await authenticated(request(createApp(config, offlinePool)), 'get', `${tasksPath}?runId=manual`)
      .expect('Content-Type', json).expect(503, { error: 'База данных недоступна.' });
  } finally {
    await offlinePool.end();
    await new Promise((resolve) => endpoint.close(resolve));
  }
});

describe('Интеграция с PostgreSQL', () => {
  let pool;
  let api;
  let initialized = false;
  const call = (method, path) => authenticated(api, method, path);
  const manualList = `${tasksPath}?runId=manual`;
  const stored = async (id) => (await pool.query('SELECT * FROM public.tasks WHERE id = $1', [id])).rows[0];

  before(async () => {
    const url = process.env.TEST_DATABASE_URL;
    assert.ok(url, 'Укажите TEST_DATABASE_URL для отдельной PostgreSQL.');
    assert.ok(URL.canParse(url) && /_test$/.test(new URL(url).pathname),
      'Имя базы в TEST_DATABASE_URL должно оканчиваться на _test.');
    const database = new URL(url).pathname;
    const workingUrl = process.env.DATABASE_URL;
    assert.ok(!workingUrl || !URL.canParse(workingUrl) || new URL(workingUrl).pathname !== database,
      'Тестовая и рабочая базы должны иметь разные имена.');
    pool = createPool(url);
    try {
      await pool.query(await readFile(new URL('../sql/init.sql', import.meta.url), 'utf8'));
    } catch {
      assert.fail('Не удалось подключиться к тестовой PostgreSQL или инициализировать схему.');
    }
    initialized = true;
    api = request(createApp(config, pool));
  });

  after(async () => {
    try {
      if (initialized) {
        await pool.query('DELETE FROM public.tasks WHERE owner_login IN ($1, $2)', [ownerLogin, otherLogin]);
      }
    } finally {
      await pool?.end();
    }
  });

  test('создание, чтение, PATCH и DELETE через API с проверкой записей в БД', async () => {
    await call('get', manualList).expect('Content-Type', json).expect(200, []);
    const before = Date.now();
    const { body: task } = await call('post', tasksPath).send({ title: '  Задача  ', runId: 'manual' })
      .expect('Content-Type', json).expect(201);
    const { id } = task;
    assert.match(id, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    const createdAt = new Date(task.createdAt);
    assert.equal(task.createdAt, createdAt.toISOString());
    assert.ok(createdAt.getTime() >= before && createdAt.getTime() <= Date.now());
    assert.deepEqual(task, { id, ownerLogin, title: 'Задача', done: false, runId: 'manual', createdAt: task.createdAt });
    assert.deepEqual(await stored(id), { id, owner_login: ownerLogin, title: task.title, done: false, run_id: 'manual', created_at: createdAt });
    await call('get', manualList).expect(200, [task]);
    await call('get', taskPath(id)).expect('Content-Type', json).expect(200, task);

    await call('patch', taskPath(id)).send({ title: ' Новое название ' }).expect('Content-Type', json)
      .expect(200, { ...task, title: 'Новое название' });
    assert.equal((await stored(id)).title, 'Новое название');
    await call('patch', taskPath(id)).send({ done: true })
      .expect(200, { ...task, title: 'Новое название', done: true });
    assert.equal((await stored(id)).done, true);
    await call('patch', taskPath(id)).send({ title: 'Оба поля', done: false })
      .expect(200, { ...task, title: 'Оба поля', done: false });
    assert.deepEqual(await stored(id), { id, owner_login: ownerLogin, title: 'Оба поля', done: false, run_id: 'manual', created_at: createdAt });

    const removed = await call('delete', taskPath(id)).expect(204);
    assert.equal(removed.text, '');
    assert.equal(await stored(id), undefined);
    await call('delete', taskPath(id)).expect('Content-Type', json).expect(404).expect(badRequest);
  });

  test('фильтрация по runId и изоляция автора при чтении, обновлении и удалении', async () => {
    const foreignId = randomUUID();
    const { body: first } = await call('post', tasksPath).send({ title: 'Активная', runId: 'manual' }).expect(201);
    const { body: second } = await call('post', tasksPath).send({ title: 'Другой запуск', runId: 'other_run' }).expect(201);
    await pool.query('INSERT INTO public.tasks (id, owner_login, title, run_id, created_at) VALUES ($1, $2, $3, $4, NOW())',
      [foreignId, otherLogin, 'Чужая задача', 'manual']);
    await call('get', manualList).expect(200, [first]);
    await call('get', `${tasksPath}?runId=other_run`).expect(200, [second]);
    await call('get', taskPath(foreignId)).expect(404);
    await call('patch', taskPath(foreignId)).send({ done: true }).expect(404);
    await call('delete', taskPath(foreignId)).expect(404);
    assert.equal((await stored(foreignId)).done, false);
    await call('delete', taskPath(first.id)).expect(204);
  });

  test('API видит вставку, изменение и удаление, выполненные напрямую в PostgreSQL', async () => {
    const id = randomUUID();
    const createdAt = new Date().toISOString();
    const values = [id, ownerLogin, 'Добавлена из SQL', 'manual', createdAt];
    await pool.query('INSERT INTO public.tasks (id, owner_login, title, run_id, created_at) VALUES ($1, $2, $3, $4, $5)', values);
    const task = { id, ownerLogin, title: values[2], runId: 'manual', done: false, createdAt };
    await call('get', manualList).expect(200, [task]);
    await call('get', taskPath(id)).expect(200, task);
    await pool.query('UPDATE public.tasks SET title = $2, done = TRUE WHERE id = $1', [id, 'Изменена из SQL']);
    const updated = { ...task, title: 'Изменена из SQL', done: true };
    await call('get', manualList).expect(200, [updated]);
    await call('get', taskPath(id)).expect(200, updated);
    await pool.query('DELETE FROM public.tasks WHERE id = $1', [id]);
    await call('get', manualList).expect(200, []);
    await call('get', taskPath(id)).expect(404);
  });
});
