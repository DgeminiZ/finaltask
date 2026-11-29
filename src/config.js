import dotenv from 'dotenv';

export function loadConfig() {
  dotenv.config({ quiet: true });
  const required = ['OWNER_LOGIN', 'OWNER_FULL_NAME', 'API_TOKEN', 'DATABASE_URL'];
  const missing = required.filter((key) => !process.env[key]?.trim());

  if (missing.length) {
    throw new Error(`Заполните переменные окружения: ${missing.join(', ')}`);
  }

  const port = Number(process.env.PORT ?? 3000);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('PORT должен быть целым числом от 1 до 65535.');
  }
  if (/[^\x21-\x7e]/.test(process.env.API_TOKEN)) {
    throw new Error('API_TOKEN должен содержать только печатные ASCII-символы без пробелов.');
  }

  const databaseUrl = process.env.DATABASE_URL.trim();
  if (!URL.canParse(databaseUrl) || !['postgres:', 'postgresql:'].includes(new URL(databaseUrl).protocol)) {
    throw new Error('DATABASE_URL должен быть корректным URL PostgreSQL.');
  }

  return {
    port,
    ownerLogin: process.env.OWNER_LOGIN.trim(),
    ownerFullName: process.env.OWNER_FULL_NAME.trim(),
    apiToken: process.env.API_TOKEN,
    databaseUrl,
  };
}
