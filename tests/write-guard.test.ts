import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Guardia de "Ver como": toda server action y toda ruta que guarda debe pasar por runAction
 * o assertWritable, que rechazan los cambios mientras se ve como otra persona.
 * Aquí se revisa el código: un archivo de server actions o de rutas que lee la sesión por su cuenta
 * (requireMember, getCurrentMember, requirePanelSession, getPanelSession) tiene que estar en esta lista,
 * con el motivo por el que es seguro.
 */
const ALLOWED: Record<string, string> = {
  'app/panel/avisos/actions.ts':
    'Marcar avisos como leídos: revisa viewed y viewAsEnded a mano; en Ver como solo lee a dónde lleva el aviso (notificationHref).',
  'app/panel/ver-como/actions.ts': 'Empieza y termina Ver como: empezar pasa por assertWritable; terminar solo borra la cookie y anota en la bitácora.',
  'app/api/fotos/route.ts': 'Subir foto: llama a assertWritable antes de leer el archivo.',
  'app/api/fotos/acomodar/route.ts': 'Acomodar foto: llama a assertWritable antes de leer el cuerpo.',
  'app/api/avisos/route.ts': 'Solo GET: cuenta los avisos sin leer, no guarda nada.',
  'app/api/publicacion/route.ts':
    'Solo GET: da el estado de la publicación a quien ve la pantalla (lee la sesión para saber si es Ver como y apagar Publicar); poner al día la publicación en curso es del sistema y no guarda nada de la persona.',
};

/** Acciones sin sesión: las autoriza otra cosa. Nunca leen la sesión, así que "Ver como" no las toca. */
const NO_SESSION: Record<string, string> = {
  'app/confirmar-correo/actions.ts': 'Confirmar el correo: lo autoriza el enlace de un solo uso que llegó al correo nuevo.',
  'app/alumna/_acciones/entrada.ts':
    'Qué paso de la primera vez le falta a la alumna: lee su propia sesión (getAlumna), no la del equipo, y no guarda nada.',
};

const SESSION_READ = /\b(requireMember|getCurrentMember|requirePanelSession|getPanelSession)\s*\(/;
const SRC = join(__dirname, '..', 'src');

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}

// Todo src: el 'use server' puede ir al principio del archivo o dentro de una función (acción en línea).
const USE_SERVER = /(^|[\s{;])['"]use server['"]/;
const files = walk(SRC)
  .filter((p) => /\.(ts|tsx)$/.test(p))
  .map((p) => ({ rel: relative(SRC, p).split(sep).join('/'), code: readFileSync(p, 'utf8') }))
  .filter(({ rel, code }) => USE_SERVER.test(code) || /(^|\/)route\.ts$/.test(rel));

/** Las funciones exportadas de un archivo 'use server' (al principio del archivo). */
function exportedActions(code: string): { name: string; body: string }[] {
  const out: { name: string; body: string }[] = [];
  const re = /export\s+async\s+function\s+(\w+)\s*\(/g;
  let m: RegExpExecArray | null;
  const starts: { name: string; at: number }[] = [];
  while ((m = re.exec(code))) starts.push({ name: m[1], at: m.index });
  starts.forEach((s, i) => out.push({ name: s.name, body: code.slice(s.at, starts[i + 1]?.at ?? code.length) }));
  return out;
}

describe('guardia de escritura en "Ver como"', () => {
  it('reconoce el use server en línea, dentro de una función', () => {
    expect(USE_SERVER.test("export default function P() {\n  async function guardar() {\n    'use server';\n  }\n}")).toBe(true);
    expect(USE_SERVER.test('const s = "no use server aquí";')).toBe(false);
  });

  it('encuentra las server actions y las rutas', () => {
    expect(files.some((f) => f.rel === 'app/panel/usuarios/actions.ts')).toBe(true);
    expect(files.some((f) => f.rel === 'app/api/fotos/route.ts')).toBe(true);
  });

  it.each(files.map((f) => [f.rel, f.code] as const))('%s pasa por runAction o está en la lista', (rel, code) => {
    if (SESSION_READ.test(code)) {
      expect(ALLOWED[rel], `${rel} lee la sesión sin runAction: usa runAction/assertWritable o agrégalo a ALLOWED con el motivo`).toBeDefined();
    }
  });

  it('las rutas que guardan (POST, PUT, PATCH, DELETE) llaman a assertWritable', () => {
    for (const { rel, code } of files) {
      if (!rel.endsWith('/route.ts') || rel.startsWith('app/api/auth/')) continue; // Better Auth usa la sesión real
      if (/export\s+(async\s+)?function\s+(POST|PUT|PATCH|DELETE)\b/.test(code)) expect(code, rel).toMatch(/assertWritable\(/);
    }
  });

  it('la lista no tiene archivos que ya no existen o que ya no leen la sesión', () => {
    for (const rel of Object.keys(NO_SESSION)) {
      const f = files.find((x) => x.rel === rel);
      expect(f, rel).toBeDefined();
      expect(SESSION_READ.test(f!.code), rel).toBe(false);
    }
    for (const rel of Object.keys(ALLOWED)) {
      const f = files.find((x) => x.rel === rel);
      expect(f, rel).toBeDefined();
      expect(SESSION_READ.test(f!.code), rel).toBe(true);
    }
  });

  it('los archivos "use server" exportan solo con "export async function" (la forma que la guardia revisa)', () => {
    for (const { rel, code } of files) {
      if (!/^['"]use server['"]/m.test(code.trimStart().split('\n')[0] ?? '')) continue;
      expect(/export\s+const\s+\w+\s*(:[^=]+)?=\s*(async|\()/.test(code), `${rel}: usa export const; usa export async function`).toBe(false);
      expect(/export\s+default/.test(code), `${rel}: usa export default`).toBe(false);
      expect(/export\s*\{/.test(code), `${rel}: usa export { }`).toBe(false);
    }
  });

  // Las de la alumna (src/app/alumna) pasan por runAlumnaAction: su sesión es otra y ahí no existe «Ver como».
  it('toda acción exportada de un archivo "use server" pasa por runAction o runReadAction (las de la alumna, por runAlumnaAction)', () => {
    for (const { rel, code } of files) {
      if (!/^['"]use server['"]/m.test(code.trimStart().split('\n')[0] ?? '')) continue;
      if (ALLOWED[rel] || NO_SESSION[rel]) continue;
      const alumna = rel.startsWith('app/alumna/');
      for (const a of exportedActions(code)) {
        if (alumna) expect(/\brunAlumnaAction\s*\(/.test(a.body), `${rel}: ${a.name} no pasa por runAlumnaAction`).toBe(true);
        else expect(/\b(runAction|runReadAction)\s*\(/.test(a.body), `${rel}: ${a.name} no pasa por runAction ni runReadAction`).toBe(true);
      }
    }
  });

  it('la app de la alumna nunca lee la sesión del equipo', () => {
    for (const { rel, code } of files.filter((f) => f.rel.startsWith('app/alumna/'))) {
      expect(SESSION_READ.test(code) || /\b(runAction|runReadAction)\s*\(/.test(code), rel).toBe(false);
    }
  });
});
