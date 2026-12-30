import { DrizzleQueryError, eq, sql } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import { auditLog, student } from '@/db/schema';
import { almacenEnBase } from '@/lib/alertas/cuenta';
import { instalarAlertas, quitarAlertas } from '@/lib/alertas/enganche';
import type { EmailMessage } from '@/lib/email/drivers';
import type { Member } from '@/lib/member';
import type { PermissionKey } from '@/lib/permissions/catalog';
import { VIEW_AS_BLOCKED, VIEW_AS_ENDED, type PanelSession } from '@/lib/view-as';
import { at, makeStudio } from './helpers/booking';
import { createTestDb } from './helpers/db';
import { makeEquipo } from './helpers/equipo';
import { abrir } from './helpers/excel';

/* «Bajar a Excel» (spec de reportes, §10.3): la ruta, con la base de prueba y el archivo de verdad. */

const state = vi.hoisted(() => ({
  db: null as unknown,
  sesion: null as unknown,
  /** Lo que hace la librería al escribir cada archivo, antes de escribirlo. */
  alEscribir: null as null | (() => Promise<unknown>),
}));
vi.mock('server-only', () => ({}));
vi.mock('@/db', () => ({
  get db() {
    return state.db;
  },
}));
vi.mock('@/lib/session', () => ({
  getPanelSession: async () => {
    if (state.sesion instanceof Error) throw state.sesion;
    return state.sesion;
  },
}));
vi.mock('write-excel-file/node', async (original) => {
  const { default: escribir } = await original<typeof import('write-excel-file/node')>();
  return {
    default: (hojas: Parameters<typeof escribir>[0]) => ({
      toBuffer: async () => {
        await state.alEscribir?.();
        return escribir(hojas).toBuffer();
      },
    }),
  };
});
const { POST } = await import('@/app/api/panel/reportes/exportar/route');

const TODO: PermissionKey[] = ['reportes.ver', 'reportes.exportar', 'clases.ver_todas', 'alumnas.ver'];
const FEBRERO = { tipo: 'mes', dia: '2027-02-10' };
const CUERPOS = { clases: { archivo: 'clases', periodo: FEBRERO }, alumnas: { archivo: 'alumnas' }, paquetes: { archivo: 'paquetes', periodo: FEBRERO }, todo: { archivo: 'todo' } };
type Archivo = keyof typeof CUERPOS;
const URL_EXPORTAR = 'https://panel.mx/api/panel/reportes/exportar';
const SEÑUELO = 'Ana Señuelo 998 000 0001';

let db: Db;
const consola: unknown[][] = [];

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'], now: at('2027-03-12', '11:04') });
  consola.length = 0;
  for (const m of ['error', 'warn', 'info', 'log'] as const) vi.spyOn(console, m).mockImplementation((...a: unknown[]) => void consola.push(a));
  db = await createTestDb();
  state.db = db;
  state.alEscribir = null;
  await makeStudio(db);
});
afterEach(() => {
  quitarAlertas();
  vi.unstubAllEnvs();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

async function persona(permissions: PermissionKey[] = TODO): Promise<Member> {
  const e = await makeEquipo(db, 'recepcion', { permissions });
  return { id: e.id, name: e.name, role: e.role, permissions: e.permissions } as Member;
}
const entra = (real: Member | null, mas: Partial<PanelSession> = {}) => {
  state.sesion = real && { real, viewed: null, viewAsEnded: false, ...mas };
};
function peticion(cuerpo: unknown, cabeceras: Record<string, string | null> = {}, signal?: AbortSignal) {
  const body = typeof cuerpo === 'string' ? cuerpo : JSON.stringify(cuerpo);
  const headers = new Headers({ host: 'panel.mx', origin: 'https://panel.mx', 'content-type': 'application/json', 'content-length': String(Buffer.byteLength(body)) });
  for (const [k, v] of Object.entries(cabeceras)) if (v === null) headers.delete(k);
    else headers.set(k, v);
  return new Request(URL_EXPORTAR, { method: 'POST', body, headers, signal });
}
const pedir = (...a: Parameters<typeof peticion>) => POST(peticion(...a));
// En el orden en que se escribieron: con el reloj detenido, todas llevan la misma hora.
const bitacora = () => db.select().from(auditLog).where(eq(auditLog.entity, 'exportacion')).orderBy(sql`ctid`);
async function niega(r: Response, status: number, error: string, message?: string) {
  expect(r.status).toBe(status);
  expect(r.headers.get('cache-control')).toBe('no-store');
  expect(r.headers.get('content-disposition')).toBeNull();
  const dice = (await r.json()) as { error: string; message: string };
  expect(dice).toEqual({ error, message: message ?? expect.any(String) });
  return dice.message;
}
const estados = async (rs: Promise<Response>[]) => (await Promise.all(rs)).map((r) => r.status);

describe('la respuesta', () => {
  it('un archivo de Excel que se baja, no se guarda y dice cuánto pesa', async () => {
    entra(await persona());
    const r = await pedir(CUERPOS.clases);
    expect(r.status).toBe(200);
    expect(r.headers.get('content-type')).toBe('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    expect(r.headers.get('content-disposition')).toBe('attachment; filename="luma-clases-2027-02.xlsx"');
    expect(r.headers.get('cache-control')).toBe('no-store');
    const contenido = Buffer.from(await r.arrayBuffer());
    expect(r.headers.get('content-length')).toBe(String(contenido.length));
    expect(abrir(contenido).nombres).toEqual(['Por día y hora', 'Por coach', 'Quién repite', 'Notas']);
  });
});

describe('quién puede', () => {
  const DEL_DATO: Record<Archivo, PermissionKey[]> = { clases: ['clases.ver_todas'], alumnas: ['alumnas.ver'], paquetes: ['alumnas.ver'], todo: ['clases.ver_todas', 'alumnas.ver'] };

  it.each(Object.keys(CUERPOS) as Archivo[])('«%s»: con sus permisos y ningún otro, sí; sin cualquiera de ellos, no', async (archivo) => {
    const pide: PermissionKey[] = ['reportes.ver', 'reportes.exportar', ...DEL_DATO[archivo]];
    entra(await persona(pide));
    expect((await pedir(CUERPOS[archivo])).status).toBe(200);
    for (const falta of pide) {
      entra(await persona(TODO.filter((p) => p !== falta)));
      await niega(await pedir(CUERPOS[archivo]), 403, 'permiso', 'No tienes permiso para hacer esto. Pídele acceso a gerencia.');
    }
    expect(await bitacora()).toHaveLength(1);
  });

  it('sin sesión, no', async () => {
    entra(null);
    await niega(await pedir(CUERPOS.todo), 401, 'sesion', 'Tu sesión terminó. Vuelve a entrar.');
  });

  it('con «Ver como», vigente o vencido, no, aunque las dos personas puedan', async () => {
    const [real, viewed] = [await persona(), await persona()];
    entra(real, { viewed });
    await niega(await pedir(CUERPOS.todo), 403, 'permiso', VIEW_AS_BLOCKED);
    entra(real, { viewAsEnded: true });
    await niega(await pedir(CUERPOS.todo), 403, 'permiso', VIEW_AS_ENDED);
    expect(await bitacora()).toEqual([]);
  });

  it('desde otra página, no', async () => {
    entra(await persona());
    await niega(await pedir(CUERPOS.todo, { origin: 'https://otro.mx' }), 403, 'permiso');
    await niega(await pedir(CUERPOS.todo, { 'sec-fetch-site': 'cross-site' }), 403, 'permiso');
    await niega(await pedir(CUERPOS.todo, { origin: null }), 403, 'permiso');
    expect(await bitacora()).toEqual([]);
  });
});

describe('lo que se pide', () => {
  it.each([
    ['no es JSON', '{'],
    ['vacío', ''],
    ['null', 'null'],
    ['otro archivo', { archivo: 'ventas' }],
    ['clases sin periodo', { archivo: 'clases' }],
    ['periodo null', { archivo: 'paquetes', periodo: null }],
    ['alumnas con periodo', { archivo: 'alumnas', periodo: FEBRERO }],
    ['todo con periodo', { archivo: 'todo', periodo: FEBRERO }],
    ['algo de más', { archivo: 'todo', otra: 1 }],
    ['otro tipo de periodo', { archivo: 'clases', periodo: { tipo: 'ano', dia: '2027-02-10' } }],
    ['un mes con dos fechas', { archivo: 'clases', periodo: { tipo: 'mes', desde: '2027-02-01', hasta: '2027-02-02' } }],
    ['un día que no existe', { archivo: 'clases', periodo: { tipo: 'mes', dia: '2027-02-30' } }],
    ['al revés', { archivo: 'clases', periodo: { tipo: 'fechas', desde: '2027-02-10', hasta: '2027-02-01' } }],
    ['empieza después de hoy', { archivo: 'clases', periodo: { tipo: 'mes', dia: '2027-04-01' } }],
    ['más de un año', { archivo: 'clases', periodo: { tipo: 'fechas', desde: '2025-02-10', hasta: '2027-02-01' } }],
    ['bien, pero de más de 1 KB', `${JSON.stringify(CUERPOS.todo)}${' '.repeat(1024)}`],
  ])('%s: 400', async (_, cuerpo) => {
    entra(await persona());
    await niega(await pedir(cuerpo), 400, 'datos', 'Revisa los datos.');
    expect(await bitacora()).toEqual([]);
  });

  it('uno enorme que no dice su tamaño no se lee entero', async () => {
    entra(await persona());
    let partes = 0;
    let soltado = false;
    const body = new ReadableStream({
      pull: (c) => (++partes > 1000 ? c.close() : c.enqueue(new Uint8Array(512).fill(32))),
      cancel: () => void (soltado = true),
    });
    const r = await POST(new Request(URL_EXPORTAR, { method: 'POST', body, headers: { host: 'panel.mx', origin: 'https://panel.mx' }, duplex: 'half' } as RequestInit));
    await niega(r, 400, 'datos', 'Revisa los datos.');
    expect(partes).toBeLessThan(10);
    expect(soltado).toBe(true);
  });

  it('sin permiso para exportar, ni se lee', async () => {
    entra(await persona(TODO.filter((p) => p !== 'reportes.exportar')));
    const r = peticion(CUERPOS.todo);
    await niega(await POST(r), 403, 'permiso');
    expect(r.bodyUsed).toBe(false);
  });

  it('la semana, el mes y las dos fechas; «hoy» es el de Cancún', async () => {
    // 11 PM del 28 de febrero en Cancún: en UTC ya es marzo.
    vi.setSystemTime(at('2027-02-28', '23:00'));
    entra(await persona());
    const nombre = async (periodo: object) => (await pedir({ archivo: 'clases', periodo })).headers.get('content-disposition');
    expect(await nombre({ tipo: 'semana', dia: '2027-02-10' })).toContain('luma-clases-2027-02-08-a-2027-02-14.xlsx');
    expect(await nombre({ tipo: 'fechas', desde: '2027-02-10', hasta: '2027-03-05' })).toContain('luma-clases-2027-02-10-a-2027-02-28.xlsx');
    await niega(await pedir({ archivo: 'clases', periodo: { tipo: 'mes', dia: '2027-03-01' } }), 400, 'datos');
  });
});

describe('la bitácora', () => {
  it('dice quién, qué archivo y qué fechas, sin nombres de alumnas', async () => {
    await db.insert(student).values({ id: 'ana', name: 'Ana', lastName: 'Señuelo', email: 'ana@prueba.mx', phone: '+52 998 000 0001' });
    const quien = await persona();
    entra(quien);
    for (const c of [CUERPOS.todo, CUERPOS.alumnas, CUERPOS.clases, { archivo: 'paquetes', periodo: { tipo: 'semana', dia: '2027-03-12' } }]) expect((await pedir(c)).status).toBe(200);
    await db.insert(student).values({ id: 'bea', name: 'Bea', email: 'bea@prueba.mx' });
    expect((await pedir(CUERPOS.todo)).status).toBe(200);
    const filas = await bitacora();
    expect(filas.map((f) => [f.summary, f.entityId, f.fields])).toEqual([
      ['Bajó a Excel todos los datos: 1 alumna', 'todo', null],
      ['Bajó a Excel Alumnas', 'alumnas', null],
      ['Bajó a Excel Clases, febrero de 2027', 'clases', ['mes', '2027-02-01', '2027-02-28']],
      ['Bajó a Excel Paquetes, 8 a 14 mar 2027', 'paquetes', ['semana', '2027-03-08', '2027-03-14']],
      ['Bajó a Excel todos los datos: 2 alumnas', 'todo', null],
    ]);
    expect(new Set(filas.map((f) => `${f.actorId} ${f.action}`))).toEqual(new Set([`${quien.id} exportacion.bajar`]));
    expect(JSON.stringify(filas.map(({ summary, entityId, fields }) => [summary, entityId, fields]))).not.toMatch(/Ana|Señuelo|998/);
  });

  it('si no se puede escribir, no hay archivo y no cuenta en el tope', async () => {
    entra(await persona());
    await db.execute(sql`alter table audit_log rename to audit_log_x`);
    for (let i = 0; i < 3; i++) await niega(await pedir(CUERPOS.alumnas), 500, 'fallo', 'No se pudo bajar. Intenta de nuevo en un momento.');
    await db.execute(sql`alter table audit_log_x rename to audit_log`);
    for (let i = 0; i < 20; i++) expect((await pedir(CUERPOS.alumnas)).status).toBe(200);
    expect((await pedir(CUERPOS.alumnas)).status).toBe(429);
    expect(await bitacora()).toHaveLength(20);
  });
});

describe('el tope: 20 por hora y persona', () => {
  const seguidos = async (n: number) => {
    for (let i = 0; i < n; i++) expect((await pedir(CUERPOS.alumnas)).status).toBe(200);
  };

  it('20 sí, 21 no; dice a qué hora se libera, y a esa hora deja', async () => {
    const otra = await persona();
    entra(await persona());
    vi.setSystemTime(new Date(+at('2027-03-12', '11:04') + 20_000));
    await seguidos(1);
    vi.setSystemTime(at('2027-03-12', '11:40'));
    await seguidos(19);
    const DICE = 'Ya bajaste 20 archivos en esta hora. Podrás bajar otro a las 12:05 PM.';
    await niega(await pedir(CUERPOS.todo), 429, 'tope', DICE);
    // Se libera a las 12:04:20: a las 12:04 todavía no, y a las 12:05, ya.
    vi.setSystemTime(at('2027-03-12', '12:04'));
    await niega(await pedir(CUERPOS.alumnas), 429, 'tope', DICE);
    expect(await bitacora()).toHaveLength(20);
    entra(otra);
    await seguidos(1);
  });

  it('a la hora que dijo, deja; si cae en la 1, «a la 1:00 PM»', async () => {
    entra(await persona());
    vi.setSystemTime(at('2027-03-12', '12:00'));
    await seguidos(20);
    await niega(await pedir(CUERPOS.alumnas), 429, 'tope', 'Ya bajaste 20 archivos en esta hora. Podrás bajar otro a la 1:00 PM.');
    vi.setSystemTime(at('2027-03-12', '13:00'));
    await seguidos(1);
  });

  it('dos a la vez por el último lugar: entra una', async () => {
    entra(await persona());
    await seguidos(19);
    expect((await estados([pedir(CUERPOS.alumnas), pedir(CUERPOS.alumnas)])).sort()).toEqual([200, 429]);
    expect(await bitacora()).toHaveLength(20);
  });

  it('lo que se niega o falla no cuenta', async () => {
    const quien = await persona();
    entra(quien);
    await pedir({ archivo: 'x' });
    entra(quien, { viewAsEnded: true });
    await pedir(CUERPOS.alumnas);
    entra({ ...quien, permissions: new Set<PermissionKey>(['reportes.ver', 'reportes.exportar']) });
    await pedir(CUERPOS.alumnas);
    entra(quien);
    state.alEscribir = async () => { throw new Error('x'); };
    expect(await estados([pedir(CUERPOS.alumnas), pedir(CUERPOS.todo)])).toEqual([500, 500]);
    state.alEscribir = null;
    await seguidos(20);
    expect((await pedir(CUERPOS.alumnas)).status).toBe(429);
  });
});

describe('«Bajar todo», de uno en uno', () => {
  it('el segundo espera su turno, y uno que falla no traba la fila', async () => {
    let dentro = 0;
    let juntos = 0;
    let van = 0;
    state.alEscribir = async () => {
      juntos = Math.max(juntos, ++dentro);
      const este = ++van;
      await new Promise((r) => setTimeout(r, 20));
      dentro--;
      if (este === 2) throw new Error('x');
    };
    entra(await persona());
    expect(await estados([pedir(CUERPOS.todo), pedir(CUERPOS.todo), pedir(CUERPOS.todo)])).toEqual([200, 500, 200]);
    expect(juntos).toBe(1);
    expect(van).toBe(3);
  });
});

describe('«Bajar todo» que no contesta', () => {
  const MINUTO = 60_000;
  /** La primera se queda escribiendo hasta que se suelte; las demás, normal. */
  function seAtora() {
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'], now: at('2027-03-12', '11:04') });
    let soltar!: () => void;
    let empezo!: () => void;
    const empieza = new Promise<void>((r) => (empezo = r));
    let van = 0;
    state.alEscribir = async () => {
      if (++van > 1) return;
      empezo();
      await new Promise<void>((r) => (soltar = r));
    };
    return { empieza, soltar: () => soltar() };
  }

  it('a los 2 minutos falla, devuelve su lugar y suelta la fila; si acaba después, no se anota', async () => {
    entra(await persona());
    const { empieza, soltar } = seAtora();
    const [primera, segunda] = [pedir(CUERPOS.todo), pedir(CUERPOS.todo)];
    await empieza;
    let acabo = false;
    void primera.then(() => (acabo = true));
    await vi.advanceTimersByTimeAsync(2 * MINUTO - 1);
    expect(acabo).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    await niega(await primera, 500, 'fallo', 'No se pudo bajar. Intenta de nuevo en un momento.');
    expect((await segunda).status).toBe(200);
    const tercera = pedir(CUERPOS.todo);
    soltar();
    expect((await tercera).status).toBe(200);
    expect(await bitacora()).toHaveLength(2);
    for (let i = 0; i < 18; i++) expect((await pedir(CUERPOS.alumnas)).status).toBe(200);
    expect((await pedir(CUERPOS.alumnas)).status).toBe(429);
  });

  it('la hora es la de su turno, no la de cuando se pidió', async () => {
    entra(await persona());
    vi.setSystemTime(at('2027-03-12', '23:59'));
    let van = 0;
    state.alEscribir = async () => {
      if (++van === 1) vi.setSystemTime(at('2027-03-13', '00:01'));
    };
    const [a, b] = await Promise.all([pedir(CUERPOS.todo), pedir(CUERPOS.todo)]);
    expect([a, b].map((r) => r.headers.get('content-disposition'))).toEqual(['attachment; filename="luma-todo-2027-03-12.xlsx"', 'attachment; filename="luma-todo-2027-03-13.xlsx"']);
  });
});

it('queda anotado cuánto tarda cada archivo', async () => {
  entra(await persona());
  vi.stubEnv('NODE_ENV', 'production');
  for (const c of Object.values(CUERPOS)) expect((await pedir(c)).status).toBe(200);
  const tiempos = consola.map(([x]) => JSON.parse(String(x)) as { t: string; que: string; ms: number; ok: boolean });
  expect(tiempos.map((x) => [x.t, x.que, x.ok])).toEqual(Object.keys(CUERPOS).map((a) => ['tiempos', `excel.${a}`, true]));
  for (const x of tiempos) expect(x.ms).toBeGreaterThanOrEqual(0);
});

describe('si la persona se va', () => {
  it('esperando su turno: no se arma, no se anota y no cuenta', async () => {
    entra(await persona());
    const se = new AbortController();
    let van = 0;
    state.alEscribir = async () => {
      van++;
      se.abort();
    };
    const [a] = await Promise.all([pedir(CUERPOS.todo), pedir(CUERPOS.todo, {}, se.signal)]);
    expect(a.status).toBe(200);
    expect(van).toBe(1);
    expect(await bitacora()).toHaveLength(1);
    expect(consola).toEqual([]);
    state.alEscribir = null;
    for (let i = 0; i < 19; i++) expect((await pedir(CUERPOS.alumnas)).status).toBe(200);
    expect((await pedir(CUERPOS.alumnas)).status).toBe(429);
  });

  it.each(['alumnas', 'todo'] as const)('mientras se arma «%s»: no se anota y no cuenta', async (archivo) => {
    entra(await persona());
    const se = new AbortController();
    state.alEscribir = async () => se.abort();
    await pedir(CUERPOS[archivo], {}, se.signal);
    expect(await bitacora()).toEqual([]);
    expect(consola).toEqual([]);
    state.alEscribir = null;
    for (let i = 0; i < 20; i++) expect((await pedir(CUERPOS.alumnas)).status).toBe(200);
  });
});

describe('los errores no enseñan nada de adentro', () => {
  const adentro = (x: unknown): unknown => (x instanceof Error ? [x.message, x.stack, x.cause] : x);
  /** Falla con las alertas puestas: ni el registro ni el correo traen el dato. */
  async function falla(archivo: Archivo) {
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'], now: at('2027-03-12', '11:04') });
    const correos: EmailMessage[] = [];
    const sinBase = { transaction: () => Promise.reject(new Error('sin base')) } as unknown as Db;
    instalarAlertas({ para: 'dev@ejemplo.mx', almacen: almacenEnBase(() => sinBase), enviar: async (m) => void correos.push(m) });
    await niega(await pedir(CUERPOS[archivo]), 500, 'fallo', 'No se pudo bajar. Intenta de nuevo en un momento.');
    await vi.advanceTimersByTimeAsync(3_000);
    expect(correos).toHaveLength(1);
    expect(JSON.stringify([consola.map((a) => a.map(adentro)), correos])).not.toMatch(/Señuelo|998 000|Cell/);
    expect(correos[0].text).toContain('reportes · ');
    return { anotado: consola.filter(([t]) => String(t).startsWith('[reportes]')), correo: correos[0].text };
  }

  it('el de la librería', async () => {
    entra(await persona());
    state.alEscribir = async () => { throw new TypeError(`Cell value: ${SEÑUELO}`); };
    const { anotado, correo } = await falla('todo');
    expect(anotado).toEqual([['[reportes] no se pudo bajar a Excel', { archivo: 'todo', error: 'TypeError' }]]);
    expect(correo).toContain('TypeError');
  });

  it('el de la base, con sus parámetros', async () => {
    entra(await persona());
    const err = new DrizzleQueryError('select $1', [SEÑUELO], Object.assign(new Error(SEÑUELO), { code: '57014', detail: SEÑUELO }));
    // Así queda su nombre al compilar: el código y la consulta dicen qué fue.
    Object.defineProperty(err, 'constructor', { value: { name: 'a' } });
    state.db = new Proxy(db, { get: (d, p) => (p === 'transaction' ? async () => { throw err; } : Reflect.get(d, p, d)) });
    const { anotado, correo } = await falla('todo');
    expect(anotado).toEqual([['[reportes] no se pudo bajar a Excel', { archivo: 'todo', error: 'a 57014', sql: 'select $1' }]]);
    expect(correo).toContain('57014');
  });

  it('el de leer la sesión', async () => {
    state.sesion = new DrizzleQueryError('select $1', [SEÑUELO], new Error(SEÑUELO));
    const { anotado } = await falla('todo');
    expect(anotado).toEqual([['[reportes] no se pudo bajar a Excel', { archivo: null, error: 'DrizzleQueryError', sql: 'select $1' }]]);
  });
});
