import { randomUUID } from 'node:crypto';
import { eq, isNull, sql } from 'drizzle-orm';
import { expect, it } from 'vitest';
import type { Db } from '@/db';
import { nominaCierre, nominaSalida, nominaSueldo, nominaSueldoPeriodo, setting, teamMember } from '@/db/schema';
import { addDays, studioDate } from '@/lib/booking/time';
import type { Equipo } from '@/lib/equipo/acceso';
import { cambiarFrecuencia, empezar, moverInicio, quitarCambio, verCambio, verQuitarCambio } from '@/lib/nomina/ajustes';
import { REGLAS_NOMINA_KEY } from '@/lib/nomina/ajustes-guardados';
import { cerrarPeriodo } from '@/lib/nomina/cerrar';
import { NominaError } from '@/lib/nomina/errores';
import { calendarioDe, cuentaDePeriodo, leerBase, periodoCerrado, periodosAbiertos } from '@/lib/nomina/leer';
import { periodoEn, periodosHasta } from '@/lib/nomina/periodos';
import { ponerSueldo, quitarSueldo, sinSueldoDesde } from '@/lib/nomina/sueldos';
import type { Cada, PeriodoN } from '@/lib/nomina/tipos';
import { at, makeStudio } from './helpers/booking';
import { createTestDb } from './helpers/db';
import { escribirVisto, quienCobra, quitarVisto } from './helpers/nomina';

/*
 * El sueldo de una coach al azar, con semilla fija y las funciones de verdad (spec 4c §4.1, §4.3 y §16, 39, 40, 42 y 43): se
 * pone, se quita y se vuelve a poner, «Sin sueldo», se escribe lo de un periodo, sale, vuelve, cambia la frecuencia y se mueve
 * el inicio. En cada cierre, con las filas de la base y sin usar `vigente`:
 * - nada escrito a mano se paga si su sueldo o sus días fuera ya no son los de cuando se escribió;
 * - no se cierra en $0 si lo último de su sueldo, hasta ese día, es una cantidad, salvo que estuviera fuera todo el periodo.
 * Y todo lo que frena tiene salida: con lo que dice el freno, siempre se termina cerrando.
 */

const SEMILLA = Number(process.env.SEMILLA ?? 20270143);
const HISTORIAS = Number(process.env.HISTORIAS ?? 60);
const PASOS = 22;

/** mulberry32: la misma semilla da siempre lo mismo. */
function azarDe(semilla: number) {
  let s = semilla >>> 0;
  const uno = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return { de: <T,>(xs: readonly T[]) => xs[Math.floor(uno() * xs.length)], si: (p: number) => uno() < p };
}

const hechos: Record<string, number> = {};
const cuenta1 = (que: string) => void (hechos[que] = (hechos[que] ?? 0) + 1);

let db: Db;
let e: Equipo;
let coach: string;
const TABLAS = ['nomina_cierre_renglon', 'nomina_cierre_coach', 'nomina_cierre', 'nomina_sueldo_periodo', 'nomina_sueldo', 'nomina_frecuencia', 'nomina_salida'];
/** Sin disparadores, porque la foto no deja borrarse. */
const limpiar = () => db.execute(sql.raw(`do $$ begin
  perform set_config('session_replication_role', 'replica', true);
  ${TABLAS.map((t) => `delete from ${t};`).join(' ')}
  delete from setting where key = '${REGLAS_NOMINA_KEY}';
  update team_member set removed_at = null where removed_at is not null;
end $$`));

const dias = (desde: string, hasta: string) => {
  const out: string[] = [];
  for (let d = desde; d <= hasta; d = addDays(d, 1)) out.push(d);
  return out;
};
/** Día por día, de las filas de la base. */
async function diasFueraDe(p: PeriodoN): Promise<string[]> {
  const salidas = (await db.select().from(nominaSalida).where(eq(nominaSalida.coachId, coach))).map((x) => [studioDate(x.salioAt), x.volvioAt && studioDate(x.volvioAt)] as const);
  return dias(p.desde, p.hasta).filter((d) => salidas.some(([salio, volvio]) => salio <= d && (volvio === null || d < volvio)));
}
/** Lo que hay justo antes de cerrar: la foto se compara con esto. */
async function comoEsta(p: PeriodoN) {
  const sueldos = (await db.select().from(nominaSueldo)).sort((a, b) => ((a.desde ?? '') < (b.desde ?? '') ? -1 : (a.desde ?? '') > (b.desde ?? '') ? 1 : a.orden - b.orden));
  const fuera = await diasFueraDe(p);
  const salidas = await db.select().from(nominaSalida);
  return {
    // Lo último de cada cosa: de lo que ya empezó al último día, y de lo suyo que valía el primero.
    ultimo: sueldos.filter((s) => (s.desde ?? '') <= p.hasta).at(-1),
    suyo: sueldos.filter((s) => (s.desde ?? '') <= p.desde && (s.cada === null || s.cada === p.cada)).at(-1),
    fuera,
    // El día en que salió todavía estuvo: salir el primero no es estar fuera todo el periodo.
    todoFuera: salidas.some((x) => studioDate(x.salioAt) < p.desde && (x.volvioAt === null || studioDate(x.volvioAt) > p.hasta)),
    escrito: (await db.select().from(nominaSueldoPeriodo)).find((w) => w.desde === p.desde && w.hasta === p.hasta && w.cada === p.cada),
  };
}
async function revisar(p: PeriodoN, cierreId: string, antes: Awaited<ReturnType<typeof comoEsta>>): Promise<void> {
  const renglon = (await periodoCerrado(db, e, cierreId)).coaches.flatMap((c) => c.renglones).find((r) => r.tipo === 'sueldo');
  if (!renglon) {
    if (antes.escrito) cuenta1('cerrado sin sueldo con algo escrito');
    expect(antes.todoFuera || (antes.ultimo?.cents ?? null) === null).toBe(true);
    return;
  }
  expect(antes.todoFuera).toBe(false);
  const { suyo, escrito } = antes;
  expect(suyo?.cents ?? null).not.toBe(null);
  if (!escrito) {
    expect([renglon.incompleto, renglon.motivo, renglon.cents]).toEqual([false, null, suyo!.cents]);
    return;
  }
  cuenta1('cerrado con lo escrito');
  const escritoSobre = escrito.fuera === '' ? [] : escrito.fuera.split(',').flatMap((t) => dias(t.slice(0, 10), t.slice(-10)));
  expect([renglon.cents, renglon.motivo, renglon.incompleto]).toEqual([escrito.cents, escrito.motivo, escrito.motivo === null]);
  expect([escrito.deCents, escritoSobre]).toEqual([suyo!.cents, antes.fuera]);
}

async function historia(semilla: number, notas: string[]): Promise<void> {
  const { de, si } = azarDe(semilla);
  await limpiar();
  let hoy = '2027-01-02';
  const ahora = () => at(hoy, '12:00');
  const quitados: { cada: Cada; cents: number; desde: string }[] = [];
  /** Lo que la pantalla no deja se rechaza con su código; lo demás es una falla. */
  const intenta = async (que: string, f: () => Promise<unknown>): Promise<void> => {
    try {
      await f();
      cuenta1(que.split(' ')[0]);
      notas.push(`${hoy}  ${que}`);
    } catch (err) {
      if (!(err instanceof NominaError)) throw err;
      notas.push(`${hoy}  ${que}: ${err.codigo}`);
    }
  };
  // Una de cada tres empieza con lo que al azar casi no sale: algo ya escrito a mano, o un sueldo que quedó a medio periodo.
  const comienzo = de(['nada', 'nada', 'nada', 'nada', 'escrito', 'a medias']);
  await empezar(db, e, { inicio: de(['2027-01-01', '2027-01-04', '2027-01-06']), cada: comienzo === 'a medias' ? 'semana' : de(['semana', 'quincena']) }, ahora());
  if (comienzo === 'escrito') {
    hoy = '2027-01-06';
    const { inicio, frecuencias } = calendarioDe(await leerBase(db));
    const periodo = periodoEn({ inicio, frecuencias }, coach, inicio)!;
    await intenta('poner al empezar', () => ponerSueldo(db, e, { coachId: coach, cada: periodo.cada, cents: 100000, desde: inicio }, ahora()));
    await intenta('escribir al empezar', () => escribirVisto(db, e, { coachId: coach, periodo, cents: 40000, motivo: periodo.corto ? null : 'Faltó' }, ahora()));
  } else if (comienzo === 'a medias') {
    hoy = '2027-01-06';
    await intenta('siguiente quincena', () => cambiarFrecuencia(db, e, { coachId: null, cada: 'quincena', desde: 'siguiente', vioDesde: '2027-01-11' }, ahora()));
    await intenta('poner en el corto', () => ponerSueldo(db, e, { coachId: coach, cada: 'quincena', cents: 200000, desde: '2027-01-11' }, ahora()));
    await intenta('inicio quincena', () => cambiarFrecuencia(db, e, { coachId: null, cada: 'quincena', desde: 'inicio' }, ahora()));
  }

  /** Cierra el más viejo ya terminado. Lo que lo frena se arregla con lo que hay en la pantalla, y tiene que alcanzar. */
  async function cerrar(): Promise<void> {
    const p = (await periodosAbiertos(db, e, ahora())).map((x) => x.periodo).find((x) => x.hasta < hoy);
    if (!p) return;
    for (let vuelta = 0; ; vuelta++) {
      expect(vuelta, 'no tiene salida').toBeLessThan(15);
      const cuenta = await cuentaDePeriodo(db, await leerBase(db), p, ahora());
      const antes = await comoEsta(p);
      const r = await cerrarPeriodo(db, e, { id: randomUUID(), periodo: p, vio: Object.fromEntries(cuenta.coaches.map((c) => [c.coachId, c.totalCents])) }, ahora());
      if (r.estado === 'cerrado') {
        cuenta1('cierre');
        notas.push(`${hoy}  cerró ${p.cada} ${p.desde} a ${p.hasta}: ${r.totalCents}`);
        return revisar(p, r.cierreId, antes);
      }
      if (r.estado !== 'frenado') throw new Error(`No se esperaba ${r.estado}`);
      const f = r.frenos[0];
      notas.push(`${hoy}  ${p.desde} frenado: ${JSON.stringify(f)}`);
      if (f.tipo === 'falta_sueldo') {
        cuenta1(f.sueldo ? (f.sueldo.cada === p.cada ? 'falta por el suyo' : 'falta por el de la otra') : 'falta por el cambio');
        if (f.sueldo && si(0.5)) {
          // Uno que empezó en un periodo ya cerrado no se quita: entonces se pone «Sin sueldo» en este.
          try {
            await quitarSueldo(db, e, f.sueldo.id, ahora());
          } catch (err) {
            expect(err).toMatchObject({ codigo: 'PERIODO_CERRADO' });
            cuenta1('no se quita, ya cerrado');
            await sinSueldoDesde(db, e, { coachId: coach, desde: p.desde }, ahora());
          }
        } else await ponerSueldo(db, e, { coachId: coach, cada: p.cada, cents: de([100000, 200000]) }, ahora());
      } else if (f.tipo === 'falta_cuanto') {
        cuenta1(f.porConfirmar ? 'por confirmar' : 'falta cuánto');
        const incompleto = cuenta.coaches[0].renglones.some((x) => x.tipo === 'sueldo' && x.incompleto);
        await escribirVisto(db, e, { coachId: coach, periodo: p, cents: de([40000, 50000]), motivo: incompleto ? null : 'Faltó' }, ahora());
      } else throw new Error(`No se esperaba ${f.tipo}`);
    }
  }

  for (let i = 0; i < PASOS; i++) {
    hoy = addDays(hoy, de([0, 0, 1, 1, 3]));
    const base = await leerBase(db);
    const abiertos = await periodosAbiertos(db, e, ahora());
    const cerrados = new Set((await db.select({ desde: nominaCierre.desde }).from(nominaCierre)).map((x) => x.desde));
    const porVenir = periodosHasta(calendarioDe(base), coach, addDays(hoy > calendarioDe(base).inicio ? hoy : calendarioDe(base).inicio, 16)).filter((x) => !cerrados.has(x.desde));
    const inicios = [...new Set([...abiertos.map((x) => x.periodo.desde), addDays(hoy, 1), '2027-01-11', '2027-01-16', '2027-01-18', '2027-02-01'])];
    const op = de(['poner', 'poner', 'poner', 'sin', 'sin', 'quitar', 'quitar', 'reponer', 'reponer', 'escribir', 'escribir', 'escribir', 'borrar', 'inicio', 'inicio', 'siguiente', 'quitarCambio', 'mover', 'sale', 'vuelve', 'cerrar', 'cerrar']);
    const cada: Cada = de(['semana', 'quincena']);
    if (op === 'poner') {
      // Casi siempre un periodo de verdad, como los da la pantalla; a veces cualquier día.
      const p = de(porVenir);
      const x = { coachId: coach, cents: de([100000, 200000]), ...(si(0.8) ? { cada: p.cada, desde: p.desde } : { cada, ...(si(0.5) && { desde: de(inicios) }) }) };
      await intenta(`poner ${x.cada} ${x.cents} ${x.desde ?? ''}`, () => ponerSueldo(db, e, x, ahora()));
    } else if (op === 'sin') {
      const desde = si(0.8) ? de(porVenir).desde : de(inicios);
      await intenta(`sin ${desde}`, () => sinSueldoDesde(db, e, { coachId: coach, desde }, ahora()));
    } else if (op === 'quitar' && base.sueldos.length > 0) {
      const s = de(base.sueldos);
      await intenta(`quitar ${s.cada ?? 'sin'} ${s.cents ?? ''} ${s.desde ?? 'inicio'}`, async () => {
        await quitarSueldo(db, e, s.id, ahora());
        if (s.cada) quitados.push({ cada: s.cada, cents: s.cents!, desde: s.desde ?? calendarioDe(base).inicio });
      });
    } else if (op === 'reponer' && quitados.length > 0) {
      const s = quitados.at(-1)!;
      await intenta(`reponer ${s.cada} ${s.cents} ${s.desde}`, () => ponerSueldo(db, e, { coachId: coach, ...s }, ahora()));
    } else if (op === 'escribir' && abiertos.length > 0) {
      const { periodo, cuenta } = de(abiertos);
      const incompleto = cuenta.coaches.some((c) => c.renglones.some((r) => r.tipo === 'sueldo' && r.incompleto));
      await intenta(`escribir ${periodo.desde}`, () => escribirVisto(db, e, { coachId: coach, periodo, cents: de([40000, 50000]), motivo: incompleto ? null : 'Faltó' }, ahora()));
    } else if (op === 'borrar' && base.escritos.length > 0) await intenta('borrar', () => quitarVisto(db, e, de(base.escritos).id, ahora()));
    else if (op === 'inicio') await intenta(`inicio ${cada}`, () => cambiarFrecuencia(db, e, { coachId: null, cada, desde: 'inicio' }, ahora()));
    else if (op === 'siguiente') await intenta(`siguiente ${cada}`, async () => cambiarFrecuencia(db, e, { coachId: null, cada, desde: 'siguiente', vioDesde: (await verCambio(db, e, { coachId: null, cada }, ahora())).desde }, ahora()));
    else if (op === 'quitarCambio') {
      const f = calendarioDe(base).frecuencias.find((x) => x.desde !== null && x.desde > hoy);
      if (f) await intenta('quitarCambio', async () => quitarCambio(db, e, { frecuenciaId: f.id, vioSueldos: (await verQuitarCambio(db, e, f.id, ahora())).sueldos.map((s) => s.id) }, ahora()));
    } else if (op === 'mover') {
      const inicio = de(['2027-01-01', '2027-01-04', '2027-01-06', '2027-01-11']);
      await intenta(`mover ${inicio}`, () => moverInicio(db, e, { inicio, vio: calendarioDe(base).inicio }, ahora()));
    } else if (op === 'sale' || op === 'vuelve') {
      const [fuera] = await db.select().from(nominaSalida).where(isNull(nominaSalida.volvioAt));
      if ((fuera === undefined) === (op === 'sale')) await intenta(op, () => db.update(teamMember).set({ removedAt: op === 'sale' ? ahora() : null, updatedAt: ahora() }).where(eq(teamMember.id, coach)));
    } else if (op === 'cerrar') await cerrar();
  }
  // Y todo lo que quedó abierto se puede cerrar.
  hoy = addDays(hoy, 45);
  for (let i = 0; i < 6; i++) await cerrar();
}

it(`${HISTORIAS} historias de un sueldo que se pone y se quita: ningún cierre paga de más, ni en $0 sin decirlo, y todo freno tiene salida`, { timeout: 300_000 }, async () => {
  db = await createTestDb();
  coach = (await makeStudio(db)).coachId;
  await db.delete(setting);
  e = await quienCobra(db);
  for (let i = 0; i < HISTORIAS; i++) {
    const notas: string[] = [];
    try {
      await historia(SEMILLA + i, notas);
    } catch (err) {
      throw new Error(`Semilla ${SEMILLA + i}\n${notas.join('\n')}\n${(err as Error).message}`, { cause: err });
    }
  }
  // Que de verdad pasó por todo lo que cuida.
  for (const que of ['cierre', 'cerrado con lo escrito', 'cerrado sin sueldo con algo escrito', 'por confirmar', 'falta cuánto', 'falta por el suyo', 'falta por el de la otra', 'falta por el cambio', 'reponer'])
    expect([que, (hechos[que] ?? 0) > 0]).toEqual([que, true]);
});
