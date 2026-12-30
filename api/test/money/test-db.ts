import { existsSync, readFileSync } from 'fs';
import { join } from 'path';

/**
 * The tests delete every row, so they only ever use a database whose name ends in _test:
 * the one in DATABASE_URL (or api/.env) with _test added to its name.
 */
export function testDatabaseUrl(): string {
  let source = process.env.DATABASE_URL;
  const envFile = join(__dirname, '..', '..', '.env');
  if (!source && existsSync(envFile)) {
    source = /^\s*DATABASE_URL\s*=\s*["']?([^"'\r\n]+)/m.exec(
      readFileSync(envFile, 'utf8'),
    )?.[1];
  }
  if (!source) throw new Error('DATABASE_URL is missing from api/.env');

  const url = new URL(source.trim());
  if (!url.pathname.endsWith('_test')) url.pathname += '_test';
  return url.toString();
}
