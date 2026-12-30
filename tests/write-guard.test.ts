import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, posix, relative, sep } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Guardia de "Ver como": toda server action y toda ruta que guarda debe pasar por runAction
 * o assertWritable, que rechazan los cambios mientras se ve como otra persona.
 * Aquí se revisa el código: un archivo de server actions o de rutas que lee la sesión por su cuenta
 * (requireMember, getCurrentMember, requirePanelSession, getPanelSession) tiene que estar en esta lista,
 * con el motivo por el que es seguro.
 */
const ALLOWED: Record<string, string> = {
  'app/panel/reportes/actions.ts':
    'leerBajadas: solo lee las últimas bajadas (runEquipoRead); pide la sesión para no leerlas con «Ver como». No guarda nada.',
  'app/panel/avisos/actions.ts':
    'Marcar avisos como leídos: revisa viewed y viewAsEnded a mano; en Ver como solo lee a dónde lleva el aviso (notificationHref).',
  'app/panel/ver-como/actions.ts': 'Empieza y termina Ver como: empezar pasa por assertWritable; terminar solo borra la cookie y anota en la bitácora.',
  'app/api/fotos/route.ts': 'Subir foto: llama a assertWritable antes de leer el archivo.',
  'app/api/fotos/acomodar/route.ts': 'Acomodar foto: llama a assertWritable antes de leer el cuerpo.',
  'app/api/avisos/route.ts': 'Solo GET: cuenta los avisos sin leer, no guarda nada.',
  'app/api/panel/recibos/[venta]/route.ts': 'Solo GET: el PDF del recibo de una venta, con los permisos de quien se ve (permisosParaLeer); no guarda nada.',
  'app/api/panel/reportes/exportar/route.ts': 'Bajar a Excel: llama a assertWritable antes de leer el cuerpo; lo que deja escrito es su renglón en la bitácora.',
  'app/api/publicacion/route.ts':
    'Solo GET: da el estado de la publicación a quien ve la pantalla (lee la sesión para saber si es Ver como y apagar Publicar); poner al día la publicación en curso es del sistema y no guarda nada de la persona.',
};

/**
 * De los de ALLOWED, los que además pasan cada acción por un envoltorio (TEAM_WRAPPERS): leer la sesión ahí es de más, no en su
 * lugar. Así, otra acción en el mismo archivo no entra por la excepción de la que ya estaba.
 */
const ALLOWED_CON_ENVOLTORIO = ['app/panel/reportes/actions.ts'];

/** Acciones sin sesión: las autoriza otra cosa. Nunca leen la sesión, así que "Ver como" no las toca. */
const NO_SESSION: Record<string, string> = {
  'app/confirmar-correo/actions.ts': 'Confirmar el correo: lo autoriza el enlace de un solo uso que llegó al correo nuevo.',
};

/**
 * Acciones de la alumna que no pasan por runAlumnaAction, una por una («archivo#función»): solo leen su propia
 * sesión (getAlumna) y no guardan nada. Otra acción del mismo archivo sí tiene que pasar por runAlumnaAction.
 */
const ALUMNA_READ: Record<string, string> = {
  'app/alumna/_acciones/contrasena.ts#revisarCorreoNuevoAction':
    'Crea tu cuenta, paso 1: aún no hay sesión. Solo lee si el correo tiene cuenta, con su límite por correo e IP; no guarda nada.',
  'app/alumna/_acciones/contrasena.ts#revisarContrasenaNuevaAction':
    'Crea tu cuenta, paso 2: aún no hay sesión. Solo revisa el largo y si es muy conocida, con su límite por IP; no guarda nada.',
  'app/alumna/_acciones/contrasena.ts#yaTieneContrasenaAction':
    'Tras el código de Crea tu cuenta, si el reintento del guardado dice que el pase ya no está: solo lee si la alumna de su sesión (getAlumna) tiene contraseña y contesta sí o no; no guarda nada.',
  'app/alumna/_acciones/avisos.ts#pushKeyAction':
    'La llave pública de los avisos de la app (es pública: la ve cualquier navegador al suscribirse); no lee la sesión ni guarda nada.',
};

/**
 * Acciones de la alumna que escriben sin pasar por runAlumnaAction, una por una («archivo#función»), con el motivo. Leen
 * su sesión ellas mismas (getAlumna) y solo escriben sobre su propia cuenta.
 */
const ALUMNA_WRITE_SIN_RUN: Record<string, string> = {
  'app/alumna/_acciones/entrada.ts#entryStateAction':
    'Qué paso de la primera vez le falta, y qué hoja de la contraseña sigue: corre también con el alta pendiente y devuelve el estado, no un ActionResult. Solo escribe lo de la contraseña de su propia sesión (contrasenaQueSigue, Decidido en el plan 3): marca que ya se le ofreció «Crea tu contraseña» (con la marca de «Ya entraste» de su sesión) o descarta el pase.',
};

/** Rutas que guardan sin assertWritable: no usan la sesión del equipo, así que "Ver como" no existe en ellas. */
const ROUTE_EXEMPT: Record<string, string> = {
  'app/api/auth/[...all]/route.ts': 'Better Auth del equipo: entrar y salir usan la sesión real, no la vista con Ver como.',
  'app/api/alumna/auth/[...all]/route.ts': 'Better Auth de la alumna: otra instancia, con sus tablas y su cookie; ahí no existe Ver como.',
  'app/api/pruebas/contacto/route.ts': 'Solo de las pruebas en navegador (E2E=1 y fuera de producción; si no, 404): no lee la sesión ni la vista con Ver como.',
  'app/api/pagos/simulado/[ref]/route.ts':
    'Las acciones del conductor simulado: solo fuera de producción y con PAGOS_SIMULADO_LLAVE (si no, 404); no lee la sesión del equipo ni la vista con Ver como.',
  'app/api/pagos/aviso/[proveedor]/route.ts':
    'El aviso de la pasarela: lo autoriza su firma (leerAviso del conductor); no lee la sesión del equipo ni la vista con Ver como.',
  'app/api/pruebas/contrasena/route.ts': 'Solo de las pruebas en navegador (E2E=1 y fuera de producción; si no, 404): no lee la sesión ni la vista con Ver como.',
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
const all = walk(SRC)
  .filter((p) => /\.(ts|tsx)$/.test(p))
  .map((p) => ({ rel: relative(SRC, p).split(sep).join('/'), code: readFileSync(p, 'utf8') }));
const files = all.filter(({ rel, code }) => USE_SERVER.test(code) || /(^|\/)route\.ts$/.test(rel));

/** Lo de la app de la alumna: sus pantallas, sus acciones, su lógica y sus piezas. */
const ALUMNA_DIRS = ['app/alumna/', 'app/api/alumna/', 'lib/alumna/', 'components/alumna/'];
const isAlumna = (rel: string) => ALUMNA_DIRS.some((d) => rel.startsWith(d));
/** Importar algo (también `import type` y `import()`) de un módulo. */
const imports = (code: string, mod: string) => new RegExp(`(from\\s+|import\\s*\\(\\s*|import\\s+)['"]${mod.replace(/[/@-]/g, '\\$&')}['"]`).test(code);
/** La sesión y Better Auth del equipo. `@/lib/alumna-auth` es otro módulo y sí se permite. */
const TEAM_SESSION_MODULES = ['@/lib/session', '@/lib/auth', '@/lib/auth-client'];
/** runAction y Ver como del equipo (leen su sesión). De aquí solo se permite `import type` (ActionResult). */
const TEAM_RUNTIME_MODULES = ['@/lib/action-result', '@/lib/view-as'];
/**
 * Importar algo que corre de un módulo: lo mismo que `imports`, sin contar `import type … from`. Solo se quita la
 * sentencia completa al principio de una línea: un comentario que diga «import type» no tapa la importación que sigue.
 */
const IMPORT_TYPE = /^\s*import\s+type\s+(\{[^}]*\}|\*\s+as\s+\w+|\w+)\s*from\s*['"][^'"]+['"]/gm;
const importsValue = (code: string, mod: string) => imports(code.replace(IMPORT_TYPE, ''), mod);
/** La dirección de cada importación (from, import(), import '…'), tal cual se escribió. */
const specifiers = (code: string) => [...code.matchAll(/(?:from\s+|import\s*\(\s*|import\s+)['"]([^'"]+)['"]/g)].map((m) => m[1]);
/** Las importaciones relativas que llevan fuera de las carpetas de la alumna (así se saltaría la lista de arriba). */
const leavesAlumna = (rel: string, code: string) => specifiers(code).filter((s) => s.startsWith('.') && !isAlumna(`${posix.join(posix.dirname(rel), s)}/`));
/**
 * Los envoltorios del panel: `runAction`/`runReadAction` y, para las clases y las pausas, `runEquipoAction` (guarda con la
 * cuenta real, por `assertWritable`) y `runEquipoRead` (solo lee, con `permisosParaLeer`). Abajo se revisa que
 * `runEquipoAction` siga pasando por `assertWritable`.
 */
const TEAM_WRAPPERS = /\b(runAction|runReadAction|runEquipoAction|runEquipoRead)\s*\(/;
const isUseServerFile = (code: string) => /^['"]use server['"]/m.test(code.trimStart().split('\n')[0] ?? '');
/** Las rutas que guardan: `export function POST`, `export const POST =` o `export { … as POST }`. */
const WRITE_HANDLER =
  /export\s+(async\s+)?function\s+(POST|PUT|PATCH|DELETE)\b|export\s+(const|let|var)\s+(POST|PUT|PATCH|DELETE)\b|export\s+(const|let|var)\s*\{[^}]*\b(POST|PUT|PATCH|DELETE)\b|export\s*\{[^}]*\b(POST|PUT|PATCH|DELETE)\b/;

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

/** Las acciones de un archivo del equipo que no pasan por ningún envoltorio. */
const sinEnvoltorio = (rel: string, code: string) =>
  (ALLOWED[rel] && !ALLOWED_CON_ENVOLTORIO.includes(rel)) || NO_SESSION[rel] ? [] : exportedActions(code).filter((a) => !TEAM_WRAPPERS.test(a.body)).map((a) => a.name);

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

  it('reconoce las rutas que guardan, se escriban como se escriban', () => {
    for (const code of ['export async function POST(req) {}', 'export function DELETE() {}', 'export const POST = (req) => x;', 'export const PUT: H = async () => x;', 'export const { GET, POST } = toNextJsHandler(auth);', 'export { handler as PATCH };']) {
      expect(WRITE_HANDLER.test(code), code).toBe(true);
    }
    expect(WRITE_HANDLER.test('export async function GET() {}\nexport const dynamic = "force-dynamic";')).toBe(false);
  });

  it('las rutas que guardan (POST, PUT, PATCH, DELETE) llaman a assertWritable', () => {
    for (const { rel, code } of files) {
      if (!rel.endsWith('/route.ts') || ROUTE_EXEMPT[rel]) continue;
      if (WRITE_HANDLER.test(code)) expect(code, rel).toMatch(/assertWritable\(/);
    }
    for (const rel of Object.keys(ROUTE_EXEMPT)) expect(files.some((f) => f.rel === rel), rel).toBe(true);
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

  // Las de la alumna (cualquier carpeta de ALUMNA_DIRS) pasan por runAlumnaAction: su sesión es otra y ahí no existe «Ver como».
  it('toda acción exportada de un archivo "use server" pasa por runAction o runReadAction (las de la alumna, por runAlumnaAction)', () => {
    for (const { rel, code } of files) {
      if (!isUseServerFile(code)) continue;
      if (!isAlumna(rel)) {
        expect(sinEnvoltorio(rel, code), `${rel}: estas acciones no pasan por runAction ni runReadAction`).toEqual([]);
        continue;
      }
      if (ALLOWED[rel] || NO_SESSION[rel]) continue;
      for (const a of exportedActions(code)) {
        if (ALUMNA_READ[`${rel}#${a.name}`] || ALUMNA_WRITE_SIN_RUN[`${rel}#${a.name}`]) continue;
        expect(/\brunAlumnaAction\s*\(/.test(a.body), `${rel}: ${a.name} no pasa por runAlumnaAction ni está en ALUMNA_READ ni en ALUMNA_WRITE_SIN_RUN`).toBe(true);
      }
    }
  });

  it('la excepción de un archivo que usa envoltorios no cubre otra acción que se le agregue', () => {
    for (const rel of ALLOWED_CON_ENVOLTORIO) {
      expect(ALLOWED[rel], rel).toBeDefined();
      const code = files.find((f) => f.rel === rel)!.code;
      expect(sinEnvoltorio(rel, `${code}\nexport async function guardar() {\n  await requirePanelSession();\n  await db.insert(x);\n}\n`)).toEqual(['guardar']);
    }
  });

  it('runEquipoAction guarda solo con la cuenta real (assertWritable) y runEquipoRead no la usa para guardar', () => {
    const f = all.find((x) => x.rel === 'lib/equipo/sesion.ts');
    expect(f, 'lib/equipo/sesion.ts no existe').toBeDefined();
    const cuerpo = (name: string) => {
      const at = f!.code.indexOf(`export async function ${name}`);
      expect(at, name).toBeGreaterThanOrEqual(0);
      // Hasta la llave que cierra la función (la primera al principio de un renglón): sin el comentario de la siguiente.
      const fin = f!.code.indexOf('\n}', at);
      expect(fin, name).toBeGreaterThan(at);
      return f!.code.slice(at, fin);
    };
    expect(cuerpo('runEquipoAction')).toMatch(/assertWritable\(s\)/);
    expect(cuerpo('runEquipoRead')).not.toMatch(/assertWritable|\b(insert|update|delete)\s*\(/);
  });

  // Clases y pausas del panel: guardar (y refrescar el panel) solo con la cuenta real; leer nunca refresca ni guarda.
  const EQUIPO_FILES = ['app/panel/clases/actions.ts', 'app/panel/pausas/actions.ts'];
  const REFRESCA = /\b(refrescar|revalidatePath)\s*\(/;

  it('en clases y pausas, toda acción que refresca pasa por runEquipoAction y las de runEquipoRead no refrescan', () => {
    let guardan = 0;
    let leen = 0;
    for (const rel of EQUIPO_FILES) {
      const f = files.find((x) => x.rel === rel);
      expect(f, `${rel} no existe`).toBeDefined();
      for (const a of exportedActions(f!.code)) {
        const escribe = /\brunEquipoAction\s*\(/.test(a.body);
        const lee = /\brunEquipoRead\s*\(/.test(a.body);
        expect(escribe !== lee, `${rel}: ${a.name} debe usar runEquipoAction o runEquipoRead (uno solo)`).toBe(true);
        if (REFRESCA.test(a.body)) expect(escribe, `${rel}: ${a.name} refresca sin runEquipoAction`).toBe(true);
        if (lee) expect(REFRESCA.test(a.body), `${rel}: ${a.name} lee con runEquipoRead y refresca`).toBe(false);
        if (escribe) guardan++;
        if (lee) leen++;
      }
    }
    // Que la prueba de verdad mire las acciones (si cambia la forma de escribirlas, falla en vez de no revisar nada).
    expect(guardan).toBeGreaterThanOrEqual(10);
    expect(leen).toBeGreaterThanOrEqual(5);
  });

  it('cada acción de ALUMNA_READ existe y no guarda nada', () => {
    for (const key of Object.keys(ALUMNA_READ)) {
      const [rel, name] = key.split('#');
      const f = files.find((x) => x.rel === rel);
      expect(f && isUseServerFile(f.code), `${rel} no es un archivo "use server"`).toBe(true);
      const a = exportedActions(f!.code).find((x) => x.name === name);
      expect(a, `${key} no existe`).toBeDefined();
      expect(/\b(insert|update|delete)\s*\(/.test(a!.body), `${key} guarda algo: que pase por runAlumnaAction`).toBe(false);
    }
  });

  it('cada acción de ALUMNA_WRITE_SIN_RUN existe y lee la sesión de la alumna', () => {
    for (const key of Object.keys(ALUMNA_WRITE_SIN_RUN)) {
      const [rel, name] = key.split('#');
      const f = files.find((x) => x.rel === rel);
      expect(f && isUseServerFile(f.code), `${rel} no es un archivo "use server"`).toBe(true);
      const a = exportedActions(f!.code).find((x) => x.name === name);
      expect(a, `${key} no existe`).toBeDefined();
      expect(/\bgetAlumna\s*\(/.test(a!.body), `${key} no lee la sesión de la alumna`).toBe(true);
    }
  });

  // Si la base falla, runAlumnaAction escribe el error en el registro del servidor; con `sensitive`, solo su tipo.
  // Estos archivos reciben su celular, su correo o su salud: ninguna de sus acciones puede olvidarlo.
  const SENSITIVE_FILES = ['app/alumna/_acciones/perfil.ts', 'app/alumna/_acciones/salud.ts', 'app/alumna/_acciones/correo.ts', 'app/alumna/_acciones/contrasena.ts'];
  /**
   * Las acciones sin sesión de la contraseña (Crea tu cuenta) pasan por `sinSesion`, que anota solo el tipo de error: cuenta
   * como `sensitive: true`. Abajo se revisa que siga así.
   */
  const SIN_SESION = /\bsinSesion\s*\(/;
  /** Las que no reciben nada de ella. `yaTieneContrasenaAction` solo lee y anota el error con `errorSummary` (abajo). */
  const NO_DATA = new Set<string>(['app/alumna/_acciones/contrasena.ts#yaTieneContrasenaAction']);

  it('toda acción de perfil, salud y correo lleva { sensitive: true }', () => {
    for (const rel of SENSITIVE_FILES) {
      const f = files.find((x) => x.rel === rel);
      // Si uno se mueve o se renombra, la prueba falla: no se salta en silencio.
      expect(f, `${rel} no existe`).toBeDefined();
      for (const a of exportedActions(f!.code)) {
        if (NO_DATA.has(`${rel}#${a.name}`)) continue;
        expect(/\bsensitive:\s*true\b/.test(a.body) || SIN_SESION.test(a.body), `${rel}: ${a.name} no lleva sensitive: true`).toBe(true);
      }
    }
  });

  it('las de NO_DATA existen, no reciben nada y, si anotan un error, solo su tipo', () => {
    for (const key of NO_DATA) {
      const [rel, name] = key.split('#');
      const a = exportedActions(files.find((x) => x.rel === rel)?.code ?? '').find((x) => x.name === name);
      expect(a, `${key} no existe`).toBeDefined();
      expect(a!.body, `${key} recibe algo`).toMatch(new RegExp(`function ${name}\\(\\)`));
      expect(a!.body).not.toMatch(/console\.\w+\([^)]*,\s*err\s*\)/);
    }
  });

  it('sinSesion (contraseña, sin sesión) anota solo el tipo de error', () => {
    const f = files.find((x) => x.rel === 'app/alumna/_acciones/contrasena.ts');
    expect(f, 'app/alumna/_acciones/contrasena.ts no existe').toBeDefined();
    const at = f!.code.indexOf('async function sinSesion');
    expect(at, 'sinSesion no existe').toBeGreaterThanOrEqual(0);
    const cuerpo = f!.code.slice(at, f!.code.indexOf('\n}', at));
    expect(cuerpo).toMatch(/console\.error\([^)]*errorSummary\(err\)\)/);
    expect(cuerpo).not.toMatch(/console\.\w+\([^)]*,\s*err\s*\)/);
  });
});

describe('la app de la alumna y el panel no se mezclan', () => {
  it('encuentra lo de la alumna', () => {
    expect(all.some((f) => f.rel === 'lib/alumna/session.ts')).toBe(true);
    expect(all.some((f) => f.rel.startsWith('components/alumna/'))).toBe(true);
    expect(imports("import { getSession } from '@/lib/auth';", '@/lib/auth')).toBe(true);
    expect(imports("import type { X } from '@/lib/session';", '@/lib/session')).toBe(true);
    expect(imports("const m = await import('@/lib/session');", '@/lib/session')).toBe(true);
    expect(imports("import { alumnaAuth } from '@/lib/alumna-auth';", '@/lib/auth')).toBe(false);
    expect(imports("import { x } from '@/lib/auth-client';", '@/lib/auth')).toBe(false);
  });

  it('de runAction y de Ver como solo se permite el tipo (import type no llega al código que corre)', () => {
    expect(importsValue("import { runAction } from '@/lib/action-result';", '@/lib/action-result')).toBe(true);
    expect(importsValue("import { type ActionResult, toActionError } from '@/lib/action-result';", '@/lib/action-result')).toBe(true);
    expect(importsValue("const m = await import('@/lib/view-as');", '@/lib/view-as')).toBe(true);
    expect(importsValue("export { assertWritable } from '@/lib/view-as';", '@/lib/view-as')).toBe(true);
    // Un comentario que dice «import type» no tapa la importación de verdad que sigue.
    expect(importsValue("// usa import type para el tipo\nimport { runAction } from '@/lib/action-result';", '@/lib/action-result')).toBe(true);
    expect(importsValue("/* import type */\nimport { assertWritable } from '@/lib/view-as';", '@/lib/view-as')).toBe(true);
    expect(importsValue("import type { ActionResult } from '@/lib/action-result';", '@/lib/action-result')).toBe(false);
    expect(importsValue("import type {\n  ActionResult,\n} from '@/lib/action-result';", '@/lib/action-result')).toBe(false);
  });

  it('reconoce las importaciones relativas que salen de lo de la alumna', () => {
    const from = 'app/alumna/_acciones/perfil.ts';
    expect(leavesAlumna(from, "import { requireMember } from '../../../lib/session';")).toEqual(['../../../lib/session']);
    expect(leavesAlumna(from, "const m = await import('../../panel/x');")).toEqual(['../../panel/x']);
    expect(leavesAlumna(from, "export { x } from '../../../../outside';")).toEqual(['../../../../outside']);
    expect(leavesAlumna('lib/alumna/session.ts', "import x from '..';")).toEqual(['..']);
    expect(leavesAlumna(from, "import { a } from './entrada';\nimport { b } from '../_piezas/c';")).toEqual([]);
    expect(leavesAlumna(from, "import { s } from '../../../lib/alumna/session';\nimport { p } from '../../../components/alumna/p';")).toEqual([]);
    expect(leavesAlumna('lib/alumna/session.ts', "import x from '.';\nimport { y } from '@/lib/utils';")).toEqual([]);
  });

  it('nada de la alumna toca la sesión del equipo ni sus envoltorios', () => {
    for (const { rel, code } of all.filter((f) => isAlumna(f.rel))) {
      for (const mod of TEAM_SESSION_MODULES) expect(imports(code, mod), `${rel} importa ${mod}`).toBe(false);
      for (const mod of TEAM_RUNTIME_MODULES) expect(importsValue(code, mod), `${rel} importa ${mod} (solo se permite import type)`).toBe(false);
      expect(leavesAlumna(rel, code), `${rel} importa por ruta relativa algo de fuera de la alumna: usa @/`).toEqual([]);
      expect(SESSION_READ.test(code), `${rel} lee la sesión del equipo`).toBe(false);
      expect(TEAM_WRAPPERS.test(code), `${rel} usa runAction o runReadAction`).toBe(false);
    }
  });

  it('nada del panel lee la sesión de la alumna', () => {
    for (const { rel, code } of all.filter((f) => !isAlumna(f.rel))) {
      expect(imports(code, '@/lib/alumna/session') || imports(code, '@/lib/alumna/action'), `${rel} usa la sesión de la alumna`).toBe(false);
    }
  });
});
