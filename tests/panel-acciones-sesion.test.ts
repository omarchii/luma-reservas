import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it, vi } from 'vitest';

// Toda acción del panel revisa la sesión por su cuenta. El proxy deja pasar las acciones sin la cookie (si no, Next no lee
// la redirección y la hoja dice «Revisa tu internet»; ver panel-proxy-sesion): la única puerta es la acción. Esta prueba
// busca sola los archivos 'use server' de src (menos los de la alumna, que tienen su propia sesión) y llama a cada acción
// exportada sin sesión: debe mandar a Entrar antes de tocar la base, poner una cookie o volver a leer una página. Una acción
// nueva que no revise la sesión la hace fallar.

vi.mock('server-only', () => ({}));
vi.mock('@/lib/auth', () => ({ auth: { api: { getSession: async () => null }, $context: Promise.resolve({ secret: 'prueba' }) } }));
/** Lo que una acción no debe hacer antes de revisar la sesión. */
const sinSesion = vi.hoisted(() => (que: string) => () => {
  throw new Error(`${que} sin sesión`);
});
/** Lo que el proxy le pasa a la acción: la ruta de la página donde se tocó (src/proxy.ts). */
const pedido = vi.hoisted(() => ({ ruta: null as string | null }));
vi.mock('next/headers', () => ({
  headers: async () => new Headers(pedido.ruta ? { 'x-panel-ruta': pedido.ruta } : {}),
  // Borrar sí: «Dejar de ver como» borra su cookie aunque ya no haya sesión (ver-como/actions.ts), y borrar no da nada.
  cookies: async () => ({ get: () => undefined, getAll: () => [], has: () => false, set: sinSesion('puso una cookie'), delete: () => {} }),
}));
vi.mock('next/navigation', () => ({
  redirect: (to: string) => {
    throw new Error(`redirect:${to}`);
  },
}));
vi.mock('next/cache', () => ({
  revalidatePath: sinSesion('volvió a leer una página'),
  revalidateTag: sinSesion('volvió a leer una página'),
  updateTag: sinSesion('volvió a leer una página'),
  refresh: sinSesion('volvió a leer una página'),
}));
vi.mock('@/db', () => ({
  db: new Proxy({}, { get: (_, prop) => (prop === 'then' ? undefined : (() => { throw new Error('tocó la base sin sesión'); })()) }),
}));

const RAIZ = join(process.cwd(), 'src');
/** Las acciones de la alumna y de confirmar el correo: no son del panel y revisan su propia sesión (o no la piden). */
const NO_DEL_PANEL = [/^src\/app\/alumna\//, /^src\/app\/confirmar-correo\/actions\.ts$/];
const relativa = (ruta: string) => relative(process.cwd(), ruta).replaceAll('\\', '/');

function archivos(dir: string): string[] {
  return readdirSync(dir).flatMap((nombre) => {
    const ruta = join(dir, nombre);
    if (statSync(ruta).isDirectory()) return archivos(ruta);
    return /\.tsx?$/.test(nombre) && !/\.test\.tsx?$/.test(nombre) ? [ruta] : [];
  });
}

/** 'use server' como primera instrucción del archivo (los comentarios de arriba no cuentan). */
const esDeServidor = (ruta: string) => /^(?:\s|\/\/[^\n]*\n|\/\*[\s\S]*?\*\/)*['"]use server['"]/.test(readFileSync(ruta, 'utf8'));

const DEL_PANEL = archivos(RAIZ).filter((ruta) => !NO_DEL_PANEL.some((re) => re.test(relativa(ruta))));
const DE_SERVIDOR = DEL_PANEL.filter(esDeServidor);

describe('toda acción del panel revisa la sesión', () => {
  it('encuentra los archivos de acciones', () => {
    expect(DE_SERVIDOR.length).toBeGreaterThanOrEqual(17);
  });

  it('no hay acciones escritas dentro de un componente: esta prueba no las vería', () => {
    const sueltas = DEL_PANEL.filter((ruta) => !esDeServidor(ruta) && /['"]use server['"]/.test(readFileSync(ruta, 'utf8')));
    expect(sueltas.map(relativa)).toEqual([]);
  });

  for (const ruta of DE_SERVIDOR) {
    const nombre = relativa(ruta);
    it(`${nombre}: cada acción, sin sesión, manda a Entrar sin hacer nada antes`, async () => {
      const mod = (await import(ruta)) as Record<string, unknown>;
      const acciones = Object.entries(mod).filter(([, v]) => typeof v === 'function') as [string, (...a: unknown[]) => unknown][];
      expect(acciones.length, 'un archivo de acciones sin acciones').toBeGreaterThan(0);
      for (const [accion, fn] of acciones) {
        await expect(Promise.resolve().then(() => fn(undefined)), accion).rejects.toThrow('redirect:/entrar');
      }
    });
  }

  it('manda a Entrar con la ruta de la página donde se tocó, para volver ahí', async () => {
    const { runEquipoAction } = await import('@/lib/equipo/sesion');
    const { runAction, runReadAction } = await import('@/lib/action-result');
    pedido.ruta = '/panel/clases';
    try {
      for (const run of [runEquipoAction, runAction, runReadAction]) {
        // Con la marca de que se cerró: Entrar dice «Tu sesión se cerró. Entra para seguir.» (bloque 12).
        await expect((run as (fn: () => Promise<number>) => Promise<unknown>)(async () => 1)).rejects.toThrow('redirect:/entrar?volver=%2Fpanel%2Fclases&sesion=cerrada');
      }
      // Lo que no sea del panel no se pasa: Entrar caería en Inicio de todos modos (safeNext).
      pedido.ruta = 'https://otro.mx/panel';
      await expect(runAction(async () => 1)).rejects.toThrow(/^redirect:\/entrar\?sesion=cerrada$/);
    } finally {
      pedido.ruta = null;
    }
  });
});
