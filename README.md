# Список дел на Express и PostgreSQL

## О проекте

«Список дел» — приложение для индивидуальной итоговой работы по Node.js. После входа по API-токену автор может добавлять, редактировать и удалять задачи, отмечать их выполнение и фильтровать список по статусу. Интерфейс показывает имя автора, логин Moodle и счётчики задач.

## Развёртывание

Приложение доступно по HTTPS: [todo-express-9nqe.onrender.com](https://todo-express-9nqe.onrender.com/). Сервер размещён на Render Free, база — на Supabase Free. Схема применена через SQL Editor. Подключение выполняется через Session pooler (IPv4, порт 5432). Исходники: [GitHub](https://github.com/Alexto-IP/todo-express/tree/1fd3955), развёрнутый commit `1fd3955`. Бесплатный сервер может отвечать с задержкой после простоя.

## Стек и архитектура

Проект использует Node.js 24 LTS, Express 5, PostgreSQL 17 (локально), PostgreSQL 17.12 (Supabase, ARM64), pg 8 и dotenv 17. Клиент написан на HTML5, CSS3 и JavaScript. ES-модули разделяют запуск сервера, проверку запросов и работу с базой. Параметризованные запросы ограничивают операции логином автора. При каждом чтении API запрашивает актуальные данные из PostgreSQL.

| Путь | Назначение |
| --- | --- |
| `public/` | Браузерный интерфейс |
| `src/` | Конфигурация, HTTP-сервер, маршруты, middleware и репозиторий |
| `sql/init.sql` | Схема PostgreSQL |
| `tests/api.test.js` | Node.js Test Runner и Supertest 7 |
| `Dockerfile`, `docker-compose.yml` | Образы, локальная сеть и постоянный том |

## Схема данных

Сервер создаёт UUID и время записи, которое API отдаёт в UTC. Составной индекс ускоряет выборку по автору и идентификатору запуска.

| API | PostgreSQL | Тип |
| --- | --- | --- |
| `id` | `id` | UUID PRIMARY KEY |
| `ownerLogin` | `owner_login` | TEXT NOT NULL |
| `title` | `title` | VARCHAR(200) NOT NULL |
| `done` | `done` | BOOLEAN NOT NULL DEFAULT FALSE |
| `runId` | `run_id` | VARCHAR(64) NOT NULL |
| `createdAt` | `created_at` | TIMESTAMPTZ NOT NULL |

## Переменные окружения

Скопируйте `.env.example` в `.env` и заполните параметры. Специальные символы в строке подключения кодируйте как компоненты URL. Для облачной базы используйте параметры TLS провайдера, например `sslmode=verify-full` с доверенным сертификатом. На Render задайте OWNER_LOGIN, OWNER_FULL_NAME, API_TOKEN и DATABASE_URL в Environment Variables; HTTPS и порт обеспечивает площадка.

| Переменная | Значение |
| --- | --- |
| `PORT` | Порт HTTP, по умолчанию 3000 |
| `OWNER_LOGIN`, `OWNER_FULL_NAME` | Логин Moodle и ФИО |
| `API_TOKEN` | Собственный токен из печатных ASCII-символов без пробелов |
| `DATABASE_URL` | `postgresql://USER:PASSWORD@HOST:5432/DATABASE` |
| `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD` | Настройки контейнера PostgreSQL |
| `TEST_DATABASE_URL` | Строка подключения к отдельной тестовой базе |

## Установка, инициализация и запуск через npm

Создайте пустую базу PostgreSQL и примените схему от имени владельца. Для локальной базы используйте `127.0.0.1`. Режим разработки использует Nodemon 3.

```sh
npm ci
psql -h 127.0.0.1 -U todo_user -d todo_db -W -v ON_ERROR_STOP=1 -f sql/init.sql
npm start
# Или для разработки
npm run dev
```

## Запуск через Docker Compose

Для запуска обоих контейнеров укажите `db` как хост в `DATABASE_URL`. Контейнер базы применяет схему при первом создании тома. Если Node.js запущен на хосте, можно поднять только сервис `db` и подключиться к нему через `127.0.0.1:5432`.

```sh
docker compose up -d --build
# Или только база для запуска через npm
docker compose up -d db
```

Откройте `http://localhost:3000` или порт из настроек. Войдите по своему токену и вручную добавьте задачу `Итоговая работа 24.10.2026: <логин Moodle>`, подставив свой логин. Интерфейс назначит ей `runId=manual`.

## Тесты

Поднимите отдельный PostgreSQL или воспользуйтесь тестовым сервисом Compose. Укажите в `TEST_DATABASE_URL` имя базы с окончанием `_test`. Тесты применяют схему, сверяют CRUD с прямыми SQL-операциями и удаляют созданные ими записи. Локально пройдены все 10 тестов. Облачный CRUD и подключение преподавательской роли проверены вручную.

```sh
docker compose --profile test up -d --wait test-db
# Укажите TEST_DATABASE_URL с хостом 127.0.0.1:5433 и базой todo_test.
npm test
docker compose stop test-db
```

## REST API

Для всех маршрутов `/api/` указывайте `Authorization: Bearer <token>`. Завершающий слеш обязателен. Ответы API содержат JSON, а успешное удаление возвращает пустой ответ.

| Метод и путь | Данные | Успех |
| --- | --- | --- |
| GET `/login/` | Публичный логин Moodle | 200, текст |
| GET `/api/author/` | Логин и ФИО | 200 |
| GET `/api/tasks/?runId=manual` | Список по обязательному `runId` | 200 |
| POST `/api/tasks/` | `title`, `runId` | 201 |
| GET `/api/tasks/:id/` | UUID задачи | 200 |
| PATCH `/api/tasks/:id/` | `title` и/или `done` | 200 |
| DELETE `/api/tasks/:id/` | UUID задачи | 204 |
| Ошибки | JSON с полем `error` | 400, 401, 404, 503, 500 |

Примеры для Bash используют токен, введённый в текущем сеансе терминала.

```bash
base=http://localhost:3000
read -rs API_TOKEN
curl "$base/login/"
curl -H "Authorization: Bearer $API_TOKEN" "$base/api/author/"
curl -H "Authorization: Bearer $API_TOKEN" -H 'Content-Type: application/json' \
  -d '{"title":"Пример задачи","runId":"manual"}' "$base/api/tasks/"
curl -H "Authorization: Bearer $API_TOKEN" "$base/api/tasks/?runId=manual"
# Подставьте UUID из ответа POST.
id='<UUID>'
curl -H "Authorization: Bearer $API_TOKEN" "$base/api/tasks/$id/"
curl -X PATCH -H "Authorization: Bearer $API_TOKEN" -H 'Content-Type: application/json' \
  -d '{"done":true}' "$base/api/tasks/$id/"
curl -i -X DELETE -H "Authorization: Bearer $API_TOKEN" "$base/api/tasks/$id/"
unset API_TOKEN
```

## Доступ преподавателю

Команды для администратора базы в `psql`. Команда `\password` интерактивно запрашивает пароль отдельной роли.

```sql
CREATE ROLE todo_teacher LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION;
\password todo_teacher
GRANT CONNECT ON DATABASE postgres TO todo_teacher;
GRANT USAGE ON SCHEMA public TO todo_teacher;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.tasks TO todo_teacher;
```

В Supabase создана отдельная роль `todo_teacher`. Для подключения через Session pooler используется имя `todo_teacher.PROJECT_REF`, база `postgres`, порт 5432 и TLS. Проверьте эффективные права, включая наследуемые через `PUBLIC`. Для прямой вставки укажите UUID, логин автора, название, runId и время. Секреты передаются преподавателю лично, не публикуются.

## Сравнение площадок размещения

Выбран Supabase: бесплатный тариф, удобное администрирование через веб-интерфейс и проверенное независимое подключение через Session pooler. Timeweb Cloud требует оплаты выбранной конфигурации. Helios доступен бесплатно, но для проекта предпочтено облачное размещение Supabase и Render.

| Площадка | СУБД | Стоимость и бесплатное использование | Хранилище | Подключение | Собственная проверка доступности | Официальный источник | Дата |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Timeweb Cloud | PostgreSQL 14–18 | Платный DBaaS, цена зависит от конфигурации. Бесплатные условия требуют проверки | Объём диска зависит от конфигурации, квоту проверить в калькуляторе | Публичный или приватный IP, домен с TLS. Настройка `max_connections` недоступна при 1 ГБ RAM | Страницы открылись, подключение к базе требует проверки | [Тарифы](https://timeweb.cloud/services/postgresql), [PostgreSQL](https://timeweb.cloud/docs/dbaas/postgresql), [подключение](https://timeweb.cloud/docs/dbaas/postgresql/connect-to-database), [параметры](https://timeweb.cloud/docs/dbaas/postgresql/parameters) | 29.11.2026 |
| Supabase | PostgreSQL 17.12 | Free за $0, до двух активных проектов, пауза после недели простоя | 500 МБ базы на проект в Free | Прямое подключение по IPv6, по IPv4 доступен пулер в режиме session. Лимит зависит от размера вычислительного инстанса | Проект создан, схема применена, CRUD через Render и независимое подключение проверены | [Тарифы](https://supabase.com/pricing), [подключение](https://supabase.com/docs/guides/database/connecting-to-postgres), [лимиты](https://supabase.com/docs/guides/database/connecting-to-postgres/pooling-and-limits) | 29.11.2026 (источники), 30.11.2026 (подключение) |
| Helios | PostgreSQL по материалам курса; версия не уточнена | Бесплатно для студента | Квота не уточнена | Учебный доступ; возможность внешнего подключения приложения и лимиты отдельно не проверялись | Доступность Helios подтверждена автором; для развёртывания не выбран | [Курс кафедры ВТ](https://se.ifmo.ru/courses/programming-2019), [лекция о PostgreSQL, слайд 15](https://se.ifmo.ru/documents/10180/1708895/prog2-04-25_se.pdf/bab7ece0-10b8-ee5b-7ddf-4399fa39118d?t=1747809975265#page=15) | 29.11.2026 (источники), 30.11.2026 (доступность) |
