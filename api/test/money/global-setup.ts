import { execSync } from 'child_process';
import { join } from 'path';
import { testDatabaseUrl } from './test-db';

export default function globalSetup() {
  // Creates the test database on the first run, then applies any new migrations
  execSync('npx prisma migrate deploy', {
    cwd: join(__dirname, '..', '..'),
    env: { ...process.env, DATABASE_URL: testDatabaseUrl() },
    stdio: 'inherit',
  });
}
