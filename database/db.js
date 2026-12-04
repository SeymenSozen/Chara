import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import pkg from 'pg';
import chalk from 'chalk';

const { Pool } = pkg;
const C = chalk.red(':) ');

const useCertAuth = process.env.DB_AUTH_MODE === 'cert';

const resolveCertPath = (envValue, fallbackFile) => {
  const target = envValue || path.join('certs', fallbackFile);
  return path.isAbsolute(target) ? target : path.resolve(process.cwd(), target);
};

const sslConfig = useCertAuth
  ? {
      rejectUnauthorized: process.env.DB_SSL_REJECT_UNAUTHORIZED === 'true',
      ca: fs.readFileSync(resolveCertPath(process.env.DB_SSL_CA, 'ca.crt'), 'utf8'),
      cert: fs.readFileSync(resolveCertPath(process.env.DB_SSL_CERT, 'client.crt'), 'utf8'),
      key: fs.readFileSync(resolveCertPath(process.env.DB_SSL_KEY, 'client.key'), 'utf8'),
    }
  : false;

export const pool = new Pool({
  host: process.env.DB_HOST || 'localhost',
  database: process.env.DB_NAME || 'chara',
  user: process.env.DB_USER || 'chara',
  password: process.env.DB_PASSWORD,
  port: Number(process.env.DB_PORT) || 33333,
  max: 20,
  ssl: sslConfig,
});

pool.on('connect', () => {
  console.log(`${C} VeriTabanına bağlandım;`);
});

pool.on('error', (err) => {
  console.error(chalk.red(':( Beklenmeyen PostgreSQL hatası:'), err.message);
});