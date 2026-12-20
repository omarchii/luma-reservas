import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { release } from '../scripts/release-pasos';

// Sin leer el .env de la computadora ni tocar ninguna base: solo importa si `release` llega a migrar.
const { runMigrations } = vi.hoisted(() => ({ runMigrations: vi.fn() }));
vi.mock('../scripts/_env', () => ({}));
vi.mock('@/db/migrate', () => ({ runMigrations }));

const prod = {
  NODE_ENV: 'production',
  DATABASE_URL: 'postgres://u:p@localhost:5432/luma',
  BETTER_AUTH_SECRET: 'secreto',
  BETTER_AUTH_URL: 'https://app.lumapilates.mx',
  ALUMNA_HOST: 'reservas.lumapilates.mx',
  EMAIL_PROVIDER: 'resend',
  RESEND_API_KEY: 're_prueba',
  EMAIL_FROM: 'LÜMA Pilates <hola@lumapilates.mx>',
  PUBLISH_PROVIDER: 'github',
  GITHUB_TOKEN_PUBLICAR: 'tok',
  GITHUB_REPO: 'dueno/luma-web',
  CORREO_DESARROLLADOR: 'x@y.mx',
  PHOTO_STORAGE: 'r2',
  R2_ACCOUNT_ID: '0123456789abcdef0123456789abcdef',
  R2_ACCESS_KEY_ID: 'b',
  R2_SECRET_ACCESS_KEY: 'c',
  R2_BUCKET: 'd',
  R2_PUBLIC_URL: 'https://fotos.lumapilates.mx',
  VAPID_PUBLIC_KEY: 'BGvRM2KegF8XxWIOnEBjOSTSjzTTsOtCpLqXVQz6OW0a4jukRrW_YQmC2c2EouRwOYckXiHcPKP1X2bW6pDNouY',
  VAPID_PRIVATE_KEY: 'eYj1BXCN34KZ5hCuPl9iaE0wZSAKVoruXuyhnaoXxh0',
};

describe('release (lo que Railway corre antes de cada despliegue)', () => {
  beforeEach(() => {
    runMigrations.mockReset();
    // Si llega a migrar, se detiene aquí: lo que sigue (permisos, contenido) no hace falta para estas pruebas.
    runMigrations.mockRejectedValue(new Error('migró'));
  });

  it('sin VAPID_PUBLIC_KEY en producción, falla sin tocar la base', async () => {
    await expect(release({ ...prod, VAPID_PUBLIC_KEY: undefined })).rejects.toThrow('VAPID');
    expect(runMigrations).not.toHaveBeenCalled();
  });

  it('con ALUMNA_HOST igual a la dirección del panel, falla sin tocar la base', async () => {
    await expect(release({ ...prod, ALUMNA_HOST: 'app.lumapilates.mx' })).rejects.toThrow('ALUMNA_HOST no puede ser la misma dirección que BETTER_AUTH_URL');
    expect(runMigrations).not.toHaveBeenCalled();
  });

  it('sin NODE_ENV revisa como producción, igual que `next start` al arrancar', async () => {
    await expect(release({ ...prod, NODE_ENV: undefined, ALUMNA_HOST: undefined })).rejects.toThrow('Falta ALUMNA_HOST en producción');
    expect(runMigrations).not.toHaveBeenCalled();
  });

  it('con EMAIL_PROVIDER=console en producción, falla sin tocar la base', async () => {
    await expect(release({ ...prod, EMAIL_PROVIDER: 'console' })).rejects.toThrow('EMAIL_PROVIDER=console no se permite en producción');
    expect(runMigrations).not.toHaveBeenCalled();
  });

  it('con el cobro simulado en producción, falla sin tocar la base', async () => {
    await expect(release({ ...prod, PAYMENTS_PROVIDER: 'simulado', PAGOS_SIMULADO_LLAVE: 'k'.repeat(32) })).rejects.toThrow('PAYMENTS_PROVIDER=simulado no se permite en producción');
    expect(runMigrations).not.toHaveBeenCalled();
  });

  it('con Conekta a medias en producción, falla sin tocar la base', async () => {
    await expect(release({ ...prod, PAYMENTS_PROVIDER: 'conekta', CONEKTA_LLAVE_PRIVADA: 'key_privada_de_mentira' })).rejects.toThrow('Faltan variables de Conekta');
    expect(runMigrations).not.toHaveBeenCalled();
  });

  it('con todo puesto, sí migra', async () => {
    await expect(release(prod)).rejects.toThrow('migró');
    expect(runMigrations).toHaveBeenCalledTimes(1);
    expect(runMigrations.mock.calls[0][1]).toBe(prod.DATABASE_URL);
  });
});

// Si la entrada dejara de correr los pasos (una guarda, un renombre), Railway seguiría con la base sin migrar y sin aviso.
describe('la entrada de pnpm release', () => {
  it('carga el entorno y siempre corre los pasos, sin condiciones', () => {
    const src = readFileSync(join(__dirname, '..', 'scripts', 'release.ts'), 'utf8');
    expect(src.indexOf("import './_env';")).toBe(0);
    expect(src).toMatch(/^release\(\)\.catch\(/m);
    expect(src).not.toMatch(/^if\s*\(/m);
  });
});
