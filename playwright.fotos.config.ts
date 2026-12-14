import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { defineConfig } from '@playwright/test';
import base from './playwright.config';
import * as AH from './tests/e2e/alumna-helpers';

/**
 * La config del corredor de capturas (scripts/fotos.cjs; no se usa sola). Es la de siempre (mismo servidor, mismos
 * proyectos y anchos, un solo navegador) con una diferencia: el proyecto alumna-preparar no entra con las ~64 alumnas,
 * solo con Sofía y con las que nombran los archivos de la tanda (FOTOS_ARCHIVOS, que pasa el corredor). Con FOTOS_COMPLETO=1
 * entran todas, como siempre.
 *
 * Por qué así:
 * - Sofía entra siempre: es la primera alumna de la corrida y su entrada compila «pedir el código» con 60 s de espera
 *   (alumna.setup.ts); sin ella, el primer `cuentaNueva` de un archivo tendría 5 s para esa compilación.
 * - El proyecto preparar (dueña, coach, cuenta, recepción y coach de Clases) se queda entero: cada entrada anota
 *   lastSignInAt, que se ve en Usuarios («Entró por última vez»). Sin ellas esas fotos cambiarían. Son 5 entradas.
 * - Las demás alumnas solo guardan su sesión: su entrada no cambia nada que se vea en el panel ni en otra alumna.
 *   Se busca en el archivo (y en lo que importa de tests/e2e, menos los helpers) cada sesión de alumna-helpers.ts:
 *   las constantes (NUEVA_CEL…), las listas enteras (CORREOS_2C, CORREOS_AVISOS, CORREOS_2D) y las funciones
 *   (`auth2d`, `sesionYa`, `sesionAvisos`): con argumentos fijos, esa sesión; con algo que se calcula, toda su familia.
 */

const RAIZ = __dirname;
const AUTH = 'tests/e2e/.auth/';
const archivos: string[] = JSON.parse(process.env.FOTOS_ARCHIVOS ?? '[]');
const COMPLETO = process.env.FOTOS_COMPLETO === '1';

/** Cada sesión de alumna que guardan mis-clases.alumna.setup.ts y reservar.alumna.setup.ts, con su correo. */
const CORREOS: Record<string, string> = { ...AH.CORREOS_2C, ...AH.CORREOS_AVISOS, ...AH.CORREOS_2D, ...AH.CORREOS_TEXTOS };
const familia = (prefijo: string) => Object.keys(CORREOS).filter((k) => k.startsWith(prefijo));
const FAMILIAS: Record<string, { de: (...a: string[]) => string; todas: string[] }> = {
  auth2d: { de: (n) => AH.auth2d(n), todas: Object.keys(AH.CORREOS_2D) },
  sesionYa: { de: (u, a) => AH.sesionYa(u as never, a as never), todas: familia(`${AUTH}yatomado-`) },
  sesionAvisos: { de: (u, a) => AH.sesionAvisos(u as never, a as never), todas: Object.keys(AH.CORREOS_AVISOS) },
  textosDe: { de: (c, a) => AH.textosDe(c as never, a as never), todas: Object.keys(AH.CORREOS_TEXTOS) },
};
const LISTAS: Record<string, string[]> = {
  CORREOS_2C: Object.keys(AH.CORREOS_2C),
  CORREOS_AVISOS: Object.keys(AH.CORREOS_AVISOS),
  CORREOS_2D: Object.keys(AH.CORREOS_2D),
  CORREOS_TEXTOS: Object.keys(AH.CORREOS_TEXTOS),
};
/** Las constantes exportadas cuyo valor es una de esas sesiones (NUEVA_CEL, OFERTA_SIN…). */
const CONSTANTES = Object.entries(AH).filter(([, v]) => typeof v === 'string' && v in CORREOS) as [string, string][];

/** El texto del archivo y de lo que importa de tests/e2e (menos los helpers, que definen todo y lo nombrarían todo). */
function textos(archivo: string, vistos = new Set<string>()): string[] {
  const ruta = resolve(RAIZ, archivo);
  if (vistos.has(ruta) || !existsSync(ruta)) return [];
  vistos.add(ruta);
  const texto = readFileSync(ruta, 'utf8');
  const otros = [...texto.matchAll(/from\s+['"](\.{1,2}\/[^'"]+)['"]/g)]
    .map((m) => resolve(dirname(ruta), m[1].endsWith('.ts') ? m[1] : `${m[1]}.ts`))
    .filter((r) => r.startsWith(resolve(RAIZ, 'tests/e2e')) && !/[\\/](alumna-)?helpers\.ts$/.test(r));
  return [texto, ...otros.flatMap((r) => textos(r, vistos))];
}

/** Las sesiones de alumna (además de la de Sofía) que nombra el texto. */
function sesionesDe(texto: string): Set<string> {
  const out = new Set<string>();
  for (const [nombre, valor] of CONSTANTES) if (new RegExp(`\\b${nombre}\\b`).test(texto)) out.add(valor);
  for (const [nombre, claves] of Object.entries(LISTAS)) if (new RegExp(`\\b${nombre}\\b`).test(texto)) claves.forEach((k) => out.add(k));
  for (const [nombre, f] of Object.entries(FAMILIAS)) {
    // Toda mención que no sea una llamada con argumentos fijos ('a', "b" o `c` sin ${}) pide la familia entera.
    const menciones = [...texto.matchAll(new RegExp(`\\b${nombre}\\b(\\s*\\(([^()]*)\\))?`, 'g'))];
    for (const m of menciones) {
      const args = m[2] === undefined ? null : m[2].split(',').map((a) => a.trim());
      const fijos = args?.every((a) => /^(['"`])[^'"`$]*\1$/.test(a));
      if (args && fijos) out.add(f.de(...args.map((a) => a.slice(1, -1))));
      else f.todas.forEach((k) => out.add(k));
    }
  }
  // Una ruta escrita a mano: 'tests/e2e/.auth/2d-misclases-cel.json'.
  for (const m of texto.matchAll(/\.auth\/([\w.-]+\.json)/g)) if (`${AUTH}${m[1]}` in CORREOS) out.add(`${AUTH}${m[1]}`);
  return out;
}

const sesiones = new Set(archivos.flatMap((a) => textos(a)).flatMap((t) => [...sesionesDe(t)]));
const correos = [...sesiones].map((s) => CORREOS[s]).sort();
const escapar = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** Los títulos de los setups: «sesión de la alumna» (Sofía) y «entra <correo>» (las demás). */
const SOLO_ESTAS = new RegExp(` (sesión de la alumna${correos.length ? `|entra (${correos.map(escapar).join('|')})` : ''})$`);

// El corredor la imprime para que se vea qué entra.
if (process.env.FOTOS_DECIR_SESIONES === '1' && !process.env.TEST_WORKER_INDEX) {
  console.log(COMPLETO ? '› Preparación completa (todas las alumnas).' : `› Alumnas que entran: Sofía${correos.length ? `, ${correos.join(', ')}` : ''}.`);
}

export default defineConfig({
  ...base,
  projects: (base.projects ?? []).map((p) => (p.name === 'alumna-preparar' && !COMPLETO ? { ...p, grep: SOLO_ESTAS } : p)),
});
