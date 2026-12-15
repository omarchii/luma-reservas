import { createHash } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { FILTRADAS_DE_PRUEBA, createRevisarFiltrada, revisarDePrueba, usaLaListaDePrueba } from '@/lib/alumna/contrasena-filtrada';

const sha = (s: string) => createHash('sha1').update(s, 'utf8').digest('hex').toUpperCase();
const respuesta = (cuerpo: string, status = 200) => new Response(cuerpo, { status });
const como = (f: unknown) => f as typeof fetch;

describe('contraseñas filtradas (spec, §8)', () => {
  it('manda solo los 5 primeros del SHA-1, con relleno, y encuentra el resto', async () => {
    const h = sha('pilates123');
    const f = vi.fn(async (_url: string | URL | Request, _init?: RequestInit) => respuesta(`0000000000000000000000000000000000A:0\r\n${h.slice(5)}:42\r\n`));
    expect(await createRevisarFiltrada({ fetch: como(f) })('pilates123')).toBe('filtrada');
    const [url, init] = f.mock.calls[0];
    expect(String(url)).toBe(`https://api.pwnedpasswords.com/range/${h.slice(0, 5)}`);
    expect(String(url)).not.toContain(h.slice(5));
    expect(new Headers(init?.headers).get('Add-Padding')).toBe('true');
  });

  it('el relleno (cuenta 0) no cuenta; una que no está, limpia', async () => {
    const h = sha('Reformer2026');
    const f = async () => respuesta(`${h.slice(5)}:0\r\nFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFF:3\r\n`);
    expect(await createRevisarFiltrada({ fetch: como(f) })('Reformer2026')).toBe('limpia');
  });

  it('sin respuesta a tiempo, con error o con estado malo: «sin-respuesta», y anota solo el tipo de error', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const colgada = (_u: unknown, init?: RequestInit) =>
      new Promise<Response>((_, rej) => init?.signal?.addEventListener('abort', () => rej(init.signal!.reason)));
    expect(await createRevisarFiltrada({ fetch: como(colgada), timeoutMs: 20 })('x12345678')).toBe('sin-respuesta');
    expect(warn.mock.calls.at(-1)!.join(' ')).toBe('[contraseña] no respondió la revisión de conocidas: TimeoutError');
    expect(await createRevisarFiltrada({ fetch: como(async () => respuesta('', 503)) })('x12345678')).toBe('sin-respuesta');
    expect(warn.mock.calls.at(-1)!.join(' ')).toBe('[contraseña] no respondió la revisión de conocidas: estado 503');
    // El mensaje no va al registro (podría traer cualquier cosa): solo el tipo.
    const conDatos = async () => { throw new TypeError('fetch failed x12345678 sofia@prueba.mx'); };
    expect(await createRevisarFiltrada({ fetch: como(conDatos) })('x12345678')).toBe('sin-respuesta');
    expect(warn.mock.calls.at(-1)!.join(' ')).toBe('[contraseña] no respondió la revisión de conocidas: TypeError');
    const anotado = warn.mock.calls.flat().join(' ');
    expect(anotado).not.toContain('x12345678');
    expect(anotado).not.toContain(sha('x12345678').slice(0, 5));
    warn.mockRestore();
  });

  it('la lista de prueba conoce la del dibujo', async () => {
    expect(FILTRADAS_DE_PRUEBA).toContain('pilates123');
    expect(await revisarDePrueba()('pilates123')).toBe('filtrada');
    expect(await revisarDePrueba()('Reformer2026')).toBe('limpia');
  });

  it('la lista de prueba solo vale con la variable y el código fijo (nunca en producción)', () => {
    const base = { ALUMNA_FILTRADAS_LOCAL: '1', ALUMNA_CODIGO_FIJO: '482917', ALUMNA_HOST: 'reservas.localhost:3164', NODE_ENV: 'test' };
    expect(usaLaListaDePrueba(base)).toBe(true);
    expect(usaLaListaDePrueba({ ...base, ALUMNA_FILTRADAS_LOCAL: undefined })).toBe(false);
    expect(usaLaListaDePrueba({ ...base, NODE_ENV: 'production' })).toBe(false);
    expect(usaLaListaDePrueba({ ...base, ALUMNA_CODIGO_FIJO: undefined })).toBe(false);
    expect(usaLaListaDePrueba({ ...base, ALUMNA_HOST: 'reservas.lumapilates.mx' })).toBe(false);
  });
});
