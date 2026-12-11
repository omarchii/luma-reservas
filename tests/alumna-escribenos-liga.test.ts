import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import { setting } from '@/db/schema';
import { createTestDb } from './helpers/db';

// /escribenos: a dónde lleva «Escríbenos» desde una pantalla que se abre con o sin cuenta (la 404). Ver su route.ts.
const state = vi.hoisted(() => ({ alumna: null as { id: string; firstTime: { key: string; name: string; n: number; of: number } | null; textosPendientes: boolean } | null }));
vi.mock('server-only', () => ({}));
vi.mock('@/lib/alumna/session', () => ({ getAlumna: async () => state.alumna }));

const g = globalThis as unknown as { __lumaDb?: Db };
let db: Db;
beforeEach(async () => {
  db = await createTestDb();
  g.__lumaDb = db;
  state.alumna = null;
});
afterAll(() => {
  g.__lumaDb = undefined;
});

const { GET } = await import('@/app/alumna/escribenos/route');

/** La dirección a la que manda (el `digest` del redirect() de Next la trae). */
async function destino(): Promise<string> {
  const err = await GET().then(
    () => { throw new Error('no redirigió'); },
    (e: unknown) => e,
  );
  return String((err as { digest?: unknown }).digest);
}

const guardarWhatsapp = (whatsapp: string) => db.insert(setting).values({ key: 'contacto', value: { telefono: '', whatsapp, correo: 'hola@prueba.mx' } }).onConflictDoUpdate({ target: setting.key, set: { value: { telefono: '', whatsapp, correo: 'hola@prueba.mx' } } });

describe('la liga «Escríbenos» de una pantalla sin cuenta', () => {
  it('con sesión, a Escríbenos de su cuenta', async () => {
    state.alumna = { id: 'a', firstTime: null, textosPendientes: false };
    expect(await destino()).toContain(';/cuenta/escribenos;');
  });

  // Su cuenta la mandaría a terminar el paso pendiente (o a /textos) en vez de abrir la ayuda: como sin sesión.
  it('con la cuenta a medias (le falta Tus datos o Conócete), al WhatsApp', async () => {
    await guardarWhatsapp('521234567890');
    state.alumna = { id: 'a', firstTime: { key: 'datos', name: 'Tus datos', n: 1, of: 2 }, textosPendientes: false };
    expect(await destino()).toContain(';https://wa.me/521234567890?text=Hola.%20;');
  });

  it('con Términos o Privacidad por aceptar, al WhatsApp', async () => {
    await guardarWhatsapp('521234567890');
    state.alumna = { id: 'a', firstTime: null, textosPendientes: true };
    expect(await destino()).toContain(';https://wa.me/521234567890?text=Hola.%20;');
  });

  it('sin sesión, al WhatsApp del estudio con el saludo ya escrito', async () => {
    await guardarWhatsapp('521234567890');
    expect(await destino()).toContain(';https://wa.me/521234567890?text=Hola.%20;');
  });

  it('sin sesión y sin WhatsApp en Datos del estudio, a Entrar y de regreso a Escríbenos', async () => {
    expect(await destino()).toContain(';/entrar?volver=%2Fcuenta%2Fescribenos;');
  });
});
