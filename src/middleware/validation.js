import { HttpError } from './errorHandler.js';

const uuid = /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i;

function validateTitle(value) {
  if (typeof value === 'string') {
    const title = value.trim();
    if (title && title.isWellFormed() && !title.includes('\u0000') && [...title].length <= 200) {
      return title;
    }
  }
  throw new HttpError(400, 'title должен содержать от 1 до 200 допустимых символов.');
}

function validateRunId(value) {
  if (typeof value !== 'string' || value.length < 1 || value.length > 64 || /[^A-Za-z0-9_-]/.test(value)) {
    throw new HttpError(400, 'runId должен содержать от 1 до 64 латинских букв, цифр, дефисов или подчёркиваний.');
  }
  return value;
}

function validateBody(body, fields) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new HttpError(400, 'Ожидается JSON-объект.');
  }
  const keys = Object.keys(body);
  if (!keys.length || keys.some((key) => !fields.includes(key))) {
    throw new HttpError(400, 'Тело запроса пустое или содержит недопустимые поля.');
  }
}

export function taskInput(body) {
  validateBody(body, ['title', 'runId']);
  return { title: validateTitle(body.title), runId: validateRunId(body.runId) };
}

export function taskChanges(body) {
  validateBody(body, ['title', 'done']);
  const changes = {};
  if (Object.hasOwn(body, 'title')) changes.title = validateTitle(body.title);
  if (Object.hasOwn(body, 'done')) {
    if (typeof body.done !== 'boolean') throw new HttpError(400, 'done должен быть логическим значением.');
    changes.done = body.done;
  }
  return changes;
}

export function taskId(req, res, next, id) {
  if (id.length !== 36 || !uuid.test(id)) throw new HttpError(400, 'Некорректный UUID.');
  next();
}

export function taskRunId(query) {
  return validateRunId(query.runId);
}
