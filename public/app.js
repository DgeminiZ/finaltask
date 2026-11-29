const byId = (id) => document.getElementById(id);
const loginView = byId('login-view');
const tasksView = byId('tasks-view');
const account = byId('account');
const tokenInput = byId('token');
const loginError = byId('login-error');
const taskError = byId('task-error');
const taskStatus = byId('task-status');
const list = byId('task-list');
const newTitle = byId('new-title');
const dialog = byId('edit-dialog');
const editTitle = byId('edit-title');
const filters = [...document.querySelectorAll('[data-filter]')];
const lockedControls = [
  byId('login-button'), tokenInput, byId('create-button'), newTitle,
  byId('refresh'), byId('logout'),
];
const collection = '/api/tasks/';
const runId = 'manual';
let token = '';
let tasks = [];
let filter = 'all';
let busy = false;
let editingId;

async function api(path, { method = 'GET', body, credential = token } = {}) {
  const headers = { Authorization: `Bearer ${credential}` };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const response = await fetch(path, {
    method,
    headers,
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(15000),
  });
  if (response.status === 204) return;
  const payload = await response.json();
  if (!response.ok) {
    throw Object.assign(new Error(payload.error), { status: response.status });
  }
  return payload;
}

function updateControls() {
  for (const control of [...lockedControls, ...list.querySelectorAll('button, input')]) {
    control.disabled = busy;
  }
}

function render() {
  const doneCount = tasks.filter((task) => task.done).length;
  byId('active-count').textContent = tasks.length - doneCount;
  byId('done-count').textContent = doneCount;
  for (const button of filters) {
    button.setAttribute('aria-pressed', String(button.dataset.filter === filter));
  }
  const visible = filter === 'all' ? tasks : tasks.filter((task) => task.done === (filter === 'done'));
  list.replaceChildren(...visible.map(taskRow));
  taskStatus.textContent = busy ? 'Загрузка…' : '';
  if (!busy && !visible.length && !taskError.textContent) {
    taskStatus.textContent = tasks.length ? 'В этой категории пока нет задач.' : 'Задач пока нет. Добавьте первую.';
  }
  updateControls();
}

function taskRow(task) {
  const row = byId('task-template').content.firstElementChild.cloneNode(true);
  row.dataset.id = task.id;
  row.querySelector('.task-title').textContent = task.title;
  const checkbox = row.querySelector('input');
  checkbox.checked = task.done;
  checkbox.addEventListener('change', () => {
    const done = checkbox.checked;
    checkbox.checked = task.done;
    void mutate(task.id, 'PATCH', { done }, 'input');
  });
  const edit = row.querySelector('.edit');
  edit.setAttribute('aria-label', `Изменить задачу «${task.title}»`);
  edit.addEventListener('click', () => {
    editingId = task.id;
    editTitle.value = task.title;
    dialog.showModal();
    editTitle.select();
  });
  const remove = row.querySelector('.remove');
  remove.setAttribute('aria-label', `Удалить задачу «${task.title}»`);
  remove.addEventListener('click', () => {
    if (window.confirm(`Удалить задачу «${task.title}»?`)) void mutate(task.id, 'DELETE');
  });
  return row;
}

function logout(message = '') {
  token = '';
  tokenInput.value = '';
  newTitle.value = '';
  tasks = [];
  filter = 'all';
  tasksView.hidden = account.hidden = true;
  loginView.hidden = false;
  loginError.textContent = message;
  byId('author-name').textContent = '';
  byId('author-login').textContent = '';
  list.replaceChildren();
  tokenInput.focus();
}

async function run(action, errorOutput) {
  if (busy) return false;
  busy = true;
  errorOutput.textContent = '';
  updateControls();
  if (token) {
    taskStatus.textContent = 'Загрузка…';
    list.setAttribute('aria-busy', 'true');
  }
  byId('login-button').textContent = token ? 'Войти' : 'Вход…';
  let expired = false;
  try {
    await action();
    return true;
  } catch (error) {
    if (error.status === 401 && token) {
      expired = true;
    } else {
      errorOutput.textContent = error.status === 401
        ? 'Неверный API-токен.'
        : error.status ? error.message : 'Не удалось связаться с сервером. Повторите попытку.';
    }
    return false;
  } finally {
    busy = false;
    byId('login-button').textContent = 'Войти';
    list.removeAttribute('aria-busy');
    updateControls();
    if (expired) logout('Токен больше не принимается. Войдите снова.');
    if (token) render();
  }
}

async function refresh() {
  tasks = await api(`${collection}?runId=${runId}`);
}

async function mutate(id, method, body, focusSelector) {
  await run(async () => {
    await api(`${collection}${id}/`, { method, body });
    await refresh();
  }, taskError);
  if (token) {
    const row = [...list.children].find((element) => element.dataset.id === id);
    (focusSelector && row?.querySelector(focusSelector) || byId('refresh')).focus();
  }
}

byId('login-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  if (busy) return;
  const credential = tokenInput.value.trim();
  if (!/^[\x21-\x7e]+$/.test(credential)) {
    loginError.textContent = 'Введите корректный API-токен.';
    return;
  }
  const authorized = await run(async () => {
    const author = await api('/api/author/', { credential });
    token = credential;
    tokenInput.value = '';
    byId('author-name').textContent = author.fullName;
    byId('author-login').textContent = `Moodle · ${author.login}`;
    loginView.hidden = true;
    tasksView.hidden = account.hidden = false;
  }, loginError);
  if (authorized) {
    byId('tasks-heading').focus();
    await run(refresh, taskError);
  } else {
    tokenInput.focus();
  }
});

byId('logout').addEventListener('click', () => logout());
byId('refresh').addEventListener('click', async () => {
  await run(refresh, taskError);
  if (token) byId('refresh').focus();
});
for (const button of filters) {
  button.addEventListener('click', () => {
    filter = button.dataset.filter;
    render();
  });
}

byId('create-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  if (busy) return;
  await run(async () => {
    await api(collection, { method: 'POST', body: { title: newTitle.value, runId } });
    newTitle.value = '';
    await refresh();
  }, taskError);
  if (token) newTitle.focus();
});

byId('cancel-edit').addEventListener('click', () => dialog.close());
byId('edit-form').addEventListener('submit', (event) => {
  event.preventDefault();
  if (busy) return;
  dialog.close();
  void mutate(editingId, 'PATCH', { title: editTitle.value }, '.edit');
});
