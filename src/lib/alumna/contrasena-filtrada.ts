import { createHash } from 'node:crypto';
import { fixedCode } from '@/lib/alumna-auth';
import { errorSummary } from '@/lib/alumna/safe-log';

/*
 * ¿La contraseña salió en filtraciones? (spec, §8). Con el rango de Have I Been Pwned (k-anonimato): sale solo el inicio
 * del SHA-1, nunca la contraseña, y con `Add-Padding` la respuesta trae relleno (cuenta 0) para que no se sepa cuántas hay.
 * No es el plugin de Better Auth: ese revisa solo sus rutas HTTP y aquí todo va por acciones de servidor.
 */

export type Revision = 'filtrada' | 'limpia' | 'sin-respuesta';
export type RevisarFiltrada = (password: string) => Promise<Revision>;

export const FILTRADAS_URL = 'https://api.pwnedpasswords.com/range/';
/** El servicio no trae tiempo máximo: una espera colgada dejaría la hoja en «Guardando…». */
export const FILTRADAS_TIEMPO_MS = 3000;
/** Solo en pruebas (ALUMNA_FILTRADAS_LOCAL=1 con el código fijo): la del dibujo y otras tres. */
export const FILTRADAS_DE_PRUEBA = ['pilates123', 'password1', '12345678', 'qwerty123'] as const;

/**
 * Sin respuesta, el registro dice por qué (spec, §8): solo el tipo de error («TimeoutError», «TypeError») o el estado.
 * Nunca la contraseña, su hash ni el mensaje del error. guardarContrasena anota aparte que se guardó sin revisar.
 */
function sinRespuesta(tipo: string): Revision {
  console.warn('[contraseña] no respondió la revisión de conocidas:', tipo);
  return 'sin-respuesta';
}

export function createRevisarFiltrada(opts: { fetch?: typeof fetch; timeoutMs?: number } = {}): RevisarFiltrada {
  const pedir = opts.fetch ?? fetch;
  return async (password) => {
    const h = createHash('sha1').update(password, 'utf8').digest('hex').toUpperCase();
    try {
      const res = await pedir(FILTRADAS_URL + h.slice(0, 5), {
        headers: { 'Add-Padding': 'true', 'User-Agent': 'LUMA-Pilates-reservas' },
        signal: AbortSignal.timeout(opts.timeoutMs ?? FILTRADAS_TIEMPO_MS),
        cache: 'no-store',
      });
      if (!res.ok) return sinRespuesta(`estado ${res.status}`);
      const resto = h.slice(5);
      for (const renglon of (await res.text()).split('\n')) {
        const [sufijo, veces] = renglon.trim().split(':');
        // Con relleno, los inventados traen 0: no cuentan.
        if (sufijo === resto && Number(veces) > 0) return 'filtrada';
      }
      return 'limpia';
    } catch (err) {
      return sinRespuesta(errorSummary(err));
    }
  };
}

export function revisarDePrueba(): RevisarFiltrada {
  const lista = new Set<string>(FILTRADAS_DE_PRUEBA);
  return async (password) => (lista.has(password.toLowerCase()) ? 'filtrada' : 'limpia');
}

type Env = Record<string, string | undefined>;

/** La lista de prueba solo con ALUMNA_FILTRADAS_LOCAL=1 y con el código fijo (que ya exige no producción y http:// local). */
export function usaLaListaDePrueba(env: Env = process.env): boolean {
  return env.ALUMNA_FILTRADAS_LOCAL === '1' && !!fixedCode(env);
}

let servicio: RevisarFiltrada | undefined;

/** La que usa la app: la lista corta en el navegador de pruebas y en la CI (no salen a internet), el servicio en lo demás. */
export function revisarFiltradaDeLaApp(env: Env = process.env): RevisarFiltrada {
  if (usaLaListaDePrueba(env)) return revisarDePrueba();
  return (servicio ??= createRevisarFiltrada());
}
