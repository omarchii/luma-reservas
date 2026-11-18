import { loadEnvConfig } from '@next/env';

loadEnvConfig(process.cwd());

// Carga inicial desde la computadora (README › Carga inicial): con USAR_URL_PUBLICA=1 se usa la URL pública
// de Postgres que Railway pone en DATABASE_PUBLIC_URL, con SSL.
if (process.env.USAR_URL_PUBLICA === '1') {
  if (!process.env.DATABASE_PUBLIC_URL) throw new Error('Falta DATABASE_PUBLIC_URL: agrégala a la app en Railway como ${{Postgres.DATABASE_PUBLIC_URL}}.');
  process.env.DATABASE_URL = process.env.DATABASE_PUBLIC_URL;
  process.env.DATABASE_SSL = '1';
}
