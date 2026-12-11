import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';

let dbConnected = false;

/**
 * Returns whether the Prisma database connection is currently active.
 */
export function isDbConnected(): boolean {
  return dbConnected;
}

/**
 * Updates the runtime database connection state.
 */
export function setDbConnected(connected: boolean): void {
  dbConnected = connected;
}

/**
 * Loads environment variables from ENV_FILE or standard workspace locations,
 * applying local development fallbacks when critical secrets are absent.
 */
export function loadRuntimeEnv(): void {
  const candidateEnvFiles = [
    process.env.ENV_FILE,
    path.join(process.cwd(), '.env'),
    path.join(process.cwd(), 'backend', '.env'),
    path.join(__dirname, '..', '..', '.env'),
    path.join(__dirname, '..', '..', '..', 'backend', '.env'),
    path.join(__dirname, '..', '..', '..', '.env'),
  ].filter((p): p is string => Boolean(p && typeof p === 'string'));

  for (const envFile of candidateEnvFiles) {
    if (fs.existsSync(envFile)) {
      dotenv.config({ path: envFile });
      break;
    }
  }
  dotenv.config();

  if (!process.env.DATABASE_URL) {
    process.env.DATABASE_URL = 'mysql://user:password@localhost:3306/unimanager';
    console.warn('⚠️ WARNING: DATABASE_URL was not set in .env; applied default local database URL.');
  }

  if (!process.env.JWT_ACCESS_SECRET || !process.env.JWT_REFRESH_SECRET) {
    console.warn('⚠️ JWT secrets missing from environment; using local persistent fallback secrets.');
    process.env.JWT_ACCESS_SECRET = process.env.JWT_ACCESS_SECRET || 'unimanager_access_super_secret_key_12345!';
    process.env.JWT_REFRESH_SECRET = process.env.JWT_REFRESH_SECRET || 'unimanager_refresh_super_secret_key_54321!';
  }
}

/**
 * Resolves the built frontend dist directory if present.
 */
export function resolveFrontendDist(): string | undefined {
  const resourcesPath = (process as NodeJS.Process & { resourcesPath?: string }).resourcesPath;
  const candidateFrontendPaths = [
    process.env.FRONTEND_DIST,
    path.join(process.cwd(), 'frontend', 'dist'),
    path.join(__dirname, '../../../frontend/dist'),
    path.join(__dirname, '../../frontend/dist'),
    path.join(__dirname, '../../../../frontend/dist'),
    resourcesPath ? path.join(resourcesPath, 'app.asar.unpacked', 'frontend', 'dist') : undefined,
    resourcesPath ? path.join(resourcesPath, 'frontend', 'dist') : undefined,
  ].filter((p): p is string => Boolean(p && typeof p === 'string'));

  return candidateFrontendPaths.find((p) => {
    try {
      return fs.existsSync(p) && fs.existsSync(path.join(p, 'index.html'));
    } catch {
      return false;
    }
  });
}
