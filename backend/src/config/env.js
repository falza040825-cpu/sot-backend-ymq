import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const envPath = path.resolve(__dirname, '../../.env');

dotenv.config({ path: envPath });

const DEFAULT_JWT_SECRET = 'dev_ymq_content_ops_jwt_secret_change_me';

function parsePositiveInt(value, fallback, name) {
  if (value === undefined || value === '') {
    return fallback;
  }
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new Error(`Invalid numeric environment variable ${name}: "${value}"`);
  }
  return parsed;
}

const nodeEnv = (process.env.NODE_ENV || 'development').trim();
const port = parsePositiveInt(process.env.PORT, 4000, 'PORT');
const dbPort = parsePositiveInt(process.env.DB_PORT, 3306, 'DB_PORT');

const dbHost = (process.env.DB_HOST || '127.0.0.1').trim();
const dbUser = (process.env.DB_USER || 'root').trim();
const dbPassword = process.env.DB_PASSWORD ?? '';
const dbName = (process.env.DB_NAME || 'ymq_content_ops').trim();

const jwtSecret = (process.env.JWT_SECRET || DEFAULT_JWT_SECRET).trim();
const jwtExpiresIn = (process.env.JWT_EXPIRES_IN || '24h').trim();

const corsOriginRaw = (process.env.CORS_ORIGIN || 'http://localhost:5173').trim();
const corsOrigin = corsOriginRaw.includes(',')
  ? corsOriginRaw.split(',').map((origin) => origin.trim()).filter(Boolean)
  : corsOriginRaw;

const uploadDir = (process.env.UPLOAD_DIR || 'uploads').trim();

if (!dbHost || !dbUser || !dbName) {
  throw new Error('Missing required database environment variables: DB_HOST, DB_USER, or DB_NAME.');
}

if (nodeEnv === 'production' && (!process.env.JWT_SECRET || jwtSecret === DEFAULT_JWT_SECRET)) {
  throw new Error('JWT_SECRET must be explicitly configured in production.');
}

export const env = Object.freeze({
  serviceName: 'ymq-content-ops-api',
  serviceVersion: '1.0.0',
  nodeEnv,
  isProduction: nodeEnv === 'production',
  port,
  corsOrigin,
  db: Object.freeze({
    host: dbHost,
    port: dbPort,
    user: dbUser,
    password: dbPassword,
    name: dbName,
  }),
  jwt: Object.freeze({
    secret: jwtSecret,
    expiresIn: jwtExpiresIn,
  }),
  uploadDir,
});

export default env;

