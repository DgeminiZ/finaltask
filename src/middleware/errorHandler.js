export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export function notFound(req, res, next) {
  next(new HttpError(404, 'Ресурс не найден.'));
}

export function errorHandler(error, req, res, next) {
  if (res.headersSent) return next(error);
  if (error instanceof HttpError) {
    return res.status(error.status).json({ error: error.message });
  }
  if (error instanceof URIError || (error.type && error.status >= 400 && error.status < 500)) {
    return res.status(400).json({ error: 'Некорректное тело запроса или URL.' });
  }

  console.error('Внутренняя ошибка приложения.');
  return res.status(500).json({ error: 'Внутренняя ошибка сервера.' });
}
