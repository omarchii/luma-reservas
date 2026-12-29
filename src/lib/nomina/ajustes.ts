import { and, asc, eq, inArray, lt, sql } from 'drizzle-orm';
import type { Db, DbOrTx, Tx } from '@/db';
import { nominaBono, nominaFrecuencia, nominaSueldo, nominaSueldoPeriodo, setting } from '@/db/schema';
import { addDays, isRealDate, studioDate } from '@/lib/booking/time';
import type { Equipo } from '@/lib/equipo/acceso';
import { diaDeMes } from '@/lib/fechas-es';
import { puedeNomina } from './acceso';
import { DEFAULT_REGLAS_NOMINA, REGLAS_NOMINA_KEY, getReglasNomina, type ReglasNomina } from './ajustes-guardados';
import { enNomina } from './candado';
import { losMismos } from './comparar';
import { NominaError } from './errores';
import { abiertosHasta, calendarioDe, cuentaCon, datosDeCoach, leerBase, leerDatos, nombresDe, rangoDe, type Base } from './leer';
import { claveDe, diaCercano, frecuenciaEn, naturalDe, periodoEn, periodosHasta, porDesde } from './periodos';
import { type Anotacion, anotar, anotarVarios, delAl, pesos } from './textos';
import type { Ajustes, Cada, Calendario, Frecuencia, PeriodoN, Regla, Sueldo } from './tipos';
import { sueldoDe } from './vigente';

/*
 * Empezar a contar, el periodo de cada quien y los dos ajustes (spec 4c §4.2 y §7). Lo que la pantalla dice antes de guardar
 * sale de aquí mismo: `verX` y lo que guarda usan la misma cuenta, y al guardar se vuelve a leer dentro del candado.
 */

type Escoge = Cada | 'la_de_todas';
/** Lo escogido para una coach o, con `coachId` null, para todas. */
type Cambio = { coachId: string | null; cada: Escoge; desde: 'inicio' | 'siguiente' };
/** Con «siguiente», el día en que se dijo que empezaría: si mientras acabó el periodo en curso, ya es otro. */
type CambioVisto = Omit<Cambio, 'desde'> & ({ desde: 'inicio' } | { desde: 'siguiente'; vioDesde: string });
const dia = (v: string, now: Date) => typeof v === 'string' && isRealDate(v) && diaCercano(v, studioDate(now));
const esCada = (v: string): v is Cada => v === 'semana' || v === 'quincena';
const exige = (vale: boolean): void => {
  if (!vale) throw new NominaError('DATOS');
};
const porCada = (c: Escoge) => (c === 'la_de_todas' ? 'con el periodo de todas' : `por ${c}`);

/** La fila de ajustes, solo con lo que cambia: lo demás se queda como está, también lo que no se pudo leer. */
async function guardarReglas(tx: Tx, e: Equipo, cambio: Partial<ReglasNomina>, now: Date): Promise<void> {
  const [fila] = await tx.select({ value: setting.value }).from(setting).where(eq(setting.key, REGLAS_NOMINA_KEY));
  const guardado = fila?.value && typeof fila.value === 'object' && !Array.isArray(fila.value) ? fila.value : {};
  const value = { ...DEFAULT_REGLAS_NOMINA, ...guardado, ...cambio };
  const quien = { updatedBy: e.id, updatedAt: now };
  await tx.insert(setting).values({ key: REGLAS_NOMINA_KEY, value, ...quien }).onConflictDoUpdate({ target: setting.key, set: { value, version: sql`${setting.version} + 1`, ...quien } });
}

export const inicioSugerido = (cada: Cada, hoy: string) => naturalDe(cada, hoy).desde;

export async function empezar(db: Db, e: Equipo, i: { inicio: string; cada: Cada }, now: Date): Promise<void> {
  puedeNomina(e, 'editar');
  exige(dia(i.inicio, now) && esCada(i.cada));
  await enNomina(db, async (tx) => {
    const { inicio } = await getReglasNomina(tx);
    // También con el día guardado roto, que se lee como «sin empezar»: si ya hay periodos escritos, ya empezó.
    const escritas = await tx.select({ id: nominaFrecuencia.id }).from(nominaFrecuencia).limit(1);
    if (inicio !== null || escritas.length > 0) throw new NominaError('YA_EMPEZO');
    await guardarReglas(tx, e, { inicio: i.inicio }, now);
    await tx.insert(nominaFrecuencia).values({ cada: i.cada, por: e.name, porId: e.id, createdAt: now });
    await anotar(tx, e, 'nomina.empezar', null, `Empezó el pago a coaches: cuenta desde el ${diaDeMes(i.inicio)}, por ${i.cada}`);
  });
}

/** Los bonos que un inicio nuevo deja fuera, del más viejo al más nuevo: van en `datos` de `BONO_FUERA`. */
export type BonosFuera = { bonos: { id: string; coachId: string; nombre: string; dia: string; cents: number; motivo: string }[] };

/**
 * Lo que va sin día («desde el primer periodo») se mueve solo con él: el sueldo, «Dio N clases o más» y la frecuencia. Lo que
 * tiene su día, no. Lo escrito para un periodo se queda, y vale si vuelve a haber uno con esas fechas.
 */
export async function moverInicio(db: Db, e: Equipo, i: { inicio: string; vio: string }, now: Date): Promise<void> {
  puedeNomina(e, 'editar');
  exige(dia(i.inicio, now));
  await enNomina(db, async (tx) => {
    const base = await leerBase(tx);
    const { inicio } = calendarioDe(base);
    if (base.cierres.length > 0) throw new NominaError('YA_HAY_CIERRES');
    if (i.vio !== inicio) throw new NominaError('CAMBIO', { inicio });
    if (i.inicio === inicio) throw new NominaError('SIN_CAMBIOS');
    const b = nominaBono;
    const fuera = await tx.select({ id: b.id, coachId: b.coachId, dia: b.dia, cents: b.cents, motivo: b.motivo }).from(b).where(lt(b.dia, i.inicio)).orderBy(asc(b.dia), asc(b.createdAt), asc(b.id));
    if (fuera.length > 0) {
      const nombres = nombresDe(base);
      throw new NominaError('BONO_FUERA', { bonos: fuera.map((x) => ({ ...x, nombre: nombres.get(x.coachId) ?? '' })) } satisfies BonosFuera);
    }
    await guardarReglas(tx, e, { inicio: i.inicio }, now);
    await anotar(tx, e, 'nomina.mover_inicio', null, `El pago a coaches cuenta desde el ${diaDeMes(i.inicio)}; antes, desde el ${diaDeMes(inicio)}`);
  });
}

/** Lo que quedaría al cambiar, ya revisado: con esto se dice y con esto se guarda. */
type Pedido = { antes: Calendario; despues: Calendario; desde: string; suyas: Frecuencia[]; escogido: Escoge; nombre: string | null };
function revisarCambio(base: Base, i: Cambio, now: Date): Pedido {
  exige((esCada(i.cada) || (i.cada === 'la_de_todas' && i.coachId !== null)) && (i.desde === 'inicio' || i.desde === 'siguiente'));
  const antes = calendarioDe(base);
  const nombre = i.coachId === null ? null : (nombresDe(base).get(i.coachId) ?? null);
  if (i.coachId !== null && nombre === null) throw new NominaError('NO_EXISTE');
  const suyas = antes.frecuencias.filter((f) => f.coachId === i.coachId).sort(porDesde);
  const hoy = studioDate(now);
  const escogido: Escoge = suyas.filter((f) => f.desde === null || f.desde <= hoy).at(-1)?.cada ?? 'la_de_todas';
  const nueva = (desde: string | null): Frecuencia => ({ id: '', orden: Number.MAX_SAFE_INTEGER, coachId: i.coachId, cada: i.cada, desde });
  if (i.desde === 'inicio') {
    if (base.cierres.length > 0) throw new NominaError('YA_HAY_CIERRES');
    const quedan = i.cada === 'la_de_todas' ? [] : [nueva(null)];
    if (suyas.length === quedan.length && suyas.every((f) => f.desde === null && f.cada === i.cada)) throw new NominaError('SIN_CAMBIOS');
    return { antes, despues: { ...antes, frecuencias: [...antes.frecuencias.filter((f) => f.coachId !== i.coachId), ...quedan] }, desde: antes.inicio, suyas, escogido, nombre };
  }
  const pendiente = suyas.find((f) => f.desde !== null && f.desde > hoy);
  if (pendiente) throw new NominaError('YA_HAY_CAMBIO', { frecuenciaId: pendiente.id, cada: pendiente.cada, desde: pendiente.desde });
  // Se compara lo escogido y no la frecuencia que da: apartarla con la misma la deja igual cuando cambien las demás.
  if (escogido === i.cada) throw new NominaError('SIN_CAMBIOS');
  const enCurso = periodoEn(antes, i.coachId, hoy);
  if (!enCurso) throw new NominaError('NO_HA_EMPEZADO');
  const desde = addDays(enCurso.hasta, 1);
  return { antes, despues: { ...antes, frecuencias: [...antes.frecuencias, nueva(desde)] }, desde, suyas, escogido, nombre };
}

/** El día del cambio y los de los que ya hay para después: entre uno y otro, la frecuencia de una coach no se mueve. */
const cortesDesde = (cal: Calendario, coachId: string | null, desde: string): string[] => [
  desde,
  ...new Set(cal.frecuencias.flatMap((f) => (f.desde !== null && f.desde > desde && (f.coachId === null || f.coachId === coachId) ? [f.desde] : []))),
];

export type AlCambiar = { desde: string; porEscribir: { coachId: string; nombre: string }[]; reglasQueNoCuentan: string[] };

function alCambiar(base: Base, { antes, despues, desde }: Pedido, coachId: string | null): AlCambiar {
  const coaches = base.coaches.filter((c) => coachId === null || c.id === coachId);
  const conFalta = (c: { id: string }): boolean => {
    const d = datosDeCoach(base, c.id);
    // A quien ya le faltaba el de ahora, también le va a faltar el de la frecuencia nueva; si su frecuencia no se mueve, no es por esto.
    // Hasta el último sueldo escrito: el que empieza después del cambio, en la frecuencia de antes, también se escribe de nuevo.
    const hasta = d.sueldos.reduce((h, s) => (s.desde !== null && s.desde > h ? s.desde : h), desde);
    const falta = (cal: Calendario, dia: string) => sueldoDe(periodosHasta(cal, c.id, dia), d).tipo === 'falta';
    return periodosHasta(despues, c.id, addDays(periodoEn(despues, c.id, hasta)!.hasta, 1)).some((p) => p.desde >= desde && falta(despues, p.desde) && (frecuenciaEn(antes, c.id, p.desde) !== p.cada || !falta(antes, p.desde)));
  };
  // En el cambio de todas, también la de todas sin nombre: una regla «para todas» es de las que lleguen después.
  const quienes = [...(coachId === null ? [null] : []), ...coaches.map((c) => c.id)];
  const cortes = new Map(quienes.map((id) => [id, cortesDesde(antes, id, desde)]));
  const deja = (r: Regla) =>
    quienes.some(
      (id) =>
        (r.coachIds.length === 0 || (id !== null && r.coachIds.includes(id))) &&
        cortes.get(id)!.some((d) => frecuenciaEn(antes, id, d) === r.por && frecuenciaEn(despues, id, d) !== r.por && (r.hasta === null || r.hasta >= periodoEn(antes, id, d)!.hasta)),
    );
  return {
    desde,
    porEscribir: coaches.filter(conFalta).map(({ id, nombre }) => ({ coachId: id, nombre })),
    reglasQueNoCuentan: base.reglas.filter((r) => r.condicion === 'n_clases' && deja(r)).map((r) => r.id),
  };
}

/** Sin `desde`, desde el siguiente periodo. */
export async function verCambio(db: Db, e: Equipo, i: { coachId: string | null; cada: Escoge; desde?: Cambio['desde'] }, now: Date): Promise<AlCambiar> {
  puedeNomina(e, 'ver');
  const base = await leerBase(db);
  return alCambiar(base, revisarCambio(base, { ...i, desde: i.desde ?? 'siguiente' }, now), i.coachId);
}

/** «por quincena, y por semana desde el 16 de enero»: todo lo que había de ella. */
function comoIba(suyas: readonly Frecuencia[], coachId: string | null): string {
  const partes = [...(coachId !== null && suyas[0]?.desde !== null ? [porCada('la_de_todas')] : []), ...suyas.map((f) => porCada(f.cada) + (f.desde === null ? '' : ` desde el ${diaDeMes(f.desde)}`))];
  return partes.length > 1 ? `${partes.slice(0, -1).join(', ')}, y ${partes.at(-1)}` : partes[0];
}

/** `coachId` null: la de todas. `desde: 'inicio'` solo sin ningún cierre: reemplaza lo que hubiera de ella. */
export async function cambiarFrecuencia(db: Db, e: Equipo, i: CambioVisto, now: Date): Promise<{ desde: string }> {
  puedeNomina(e, 'editar');
  return enNomina(db, async (tx) => {
    const { desde, suyas, escogido, nombre } = revisarCambio(await leerBase(tx), i, now);
    if (i.desde === 'siguiente' && i.vioDesde !== desde) throw new NominaError('CAMBIO', { desde });
    const deInicio = i.desde === 'inicio';
    if (deInicio && suyas.length > 0) await tx.delete(nominaFrecuencia).where(inArray(nominaFrecuencia.id, suyas.map((f) => f.id)));
    // Desde el inicio, regresarla a la de todas es no tener nada propio.
    let id = i.coachId;
    if (!deInicio || i.cada !== 'la_de_todas') {
      [{ id }] = await tx.insert(nominaFrecuencia).values({ coachId: i.coachId, cada: i.cada, desde: deInicio ? null : desde, por: e.name, porId: e.id, createdAt: now }).returning({ id: nominaFrecuencia.id });
    }
    const que = nombre === null ? `Cambió el periodo de todas a ${i.cada}` : i.cada === 'la_de_todas' ? `Regresó a ${nombre} al periodo de todas` : `Puso a ${nombre} por ${i.cada}`;
    await anotar(tx, e, 'nomina.frecuencia', id, `${que} desde el ${deInicio ? 'primer periodo' : diaDeMes(desde)}; antes, ${deInicio ? comoIba(suyas, i.coachId) : porCada(escogido)}`);
    return { desde };
  });
}

export type AlQuitar = {
  sueldos: { id: string; coachId: string; nombre: string; cents: number }[];
  /** Lo escrito a mano para periodos que dejan de existir (`nomina_sueldo_periodo`). */
  escritos: string[];
  sinSueldoQueSiguen: { coachId: string; nombre: string }[];
  aumentosQueSiguen: { coachId: string; nombre: string; cents: number; desde: string }[];
};

/**
 * Lo que se va y lo que se queda al quitar un cambio que todavía no empieza. Se van los sueldos de la frecuencia nueva, solo de
 * quien sin él ya no la va a tener; se quedan los «Sin sueldo», los de la frecuencia que ya tenía la víspera (son aumentos) y los
 * escritos antes de este cambio, que no eran para él.
 */
async function alQuitar(db: DbOrTx, base: Base, frecuenciaId: string, now: Date): Promise<{ cambio: Frecuencia; desde: string; quita: AlQuitar }> {
  const antes = calendarioDe(base);
  const cambio = antes.frecuencias.find((f) => f.id === frecuenciaId);
  if (!cambio) throw new NominaError('NO_EXISTE');
  const { desde } = cambio;
  if (desde === null || desde <= studioDate(now)) throw new NominaError('YA_LLEGO');
  const despues = { ...antes, frecuencias: antes.frecuencias.filter((f) => f !== cambio) };
  const [s, f] = [nominaSueldo, nominaFrecuencia];
  const deAntes = new Set((await db.select({ id: s.id }).from(s).innerJoin(f, and(eq(f.id, cambio.id), lt(s.createdAt, f.createdAt)))).map((x) => x.id));
  const quita: AlQuitar = { sueldos: [], escritos: [], sinSueldoQueSiguen: [], aumentosQueSiguen: [] };
  for (const { id: coachId, nombre } of base.coaches) {
    const cortes = cortesDesde(antes, coachId, desde);
    // En el de todas, quien sigue igual por su propia excepción no se toca ni se dice.
    if (cambio.coachId === null ? cortes.every((d) => frecuenciaEn(antes, coachId, d) === frecuenciaEn(despues, coachId, d)) : cambio.coachId !== coachId) continue;
    const [nueva, vispera] = [frecuenciaEn(antes, coachId, desde), frecuenciaEn(antes, coachId, addDays(desde, -1))];
    const laDeja = nueva !== vispera && cortes.every((d) => frecuenciaEn(despues, coachId, d) !== nueva);
    const { sueldos, escritos } = datosDeCoach(base, coachId);
    const seVa = (s: Sueldo) => laDeja && s.cada === nueva && (s.desde ?? antes.inicio) >= desde && !deAntes.has(s.id);
    quita.sueldos.push(...sueldos.filter(seVa).sort(porDesde).map((s) => ({ id: s.id, coachId, nombre, cents: s.cents! })));
    // De los que siguen, por cada día el último que se escribió, que es el que vale.
    const siguen = sueldos.filter((s) => !seVa(s) && s.desde !== null && s.desde >= desde && (s.cada === null || s.cada === vispera)).sort(porDesde);
    const valen = siguen.filter((s, i) => siguen[i + 1]?.desde !== s.desde);
    if (valen.some((s) => s.cents === null)) quita.sinSueldoQueSiguen.push({ coachId, nombre });
    quita.aumentosQueSiguen.push(...valen.flatMap((s) => (s.cents === null ? [] : [{ coachId, nombre, cents: s.cents, desde: s.desde! }])));
    const existe = (cal: Calendario, x: Pick<PeriodoN, 'desde' | 'hasta' | 'cada'>) => {
      const p = periodoEn(cal, coachId, x.desde);
      return p !== null && claveDe(p) === claveDe(x);
    };
    quita.escritos.push(...escritos.filter((x) => existe(antes, x) && !existe(despues, x)).map((x) => x.id));
  }
  return { cambio, desde, quita };
}

export async function verQuitarCambio(db: Db, e: Equipo, frecuenciaId: string, now: Date): Promise<AlQuitar> {
  puedeNomina(e, 'ver');
  return (await alQuitar(db, await leerBase(db), frecuenciaId, now)).quita;
}

/** `vioSueldos`: los ids de `verQuitarCambio`. Si ya no son esos, `CAMBIO` con lo de ahora en `datos`. */
export async function quitarCambio(db: Db, e: Equipo, i: { frecuenciaId: string; vioSueldos: string[] }, now: Date): Promise<AlQuitar> {
  puedeNomina(e, 'editar');
  exige(Array.isArray(i.vioSueldos));
  return enNomina(db, async (tx) => {
    const base = await leerBase(tx);
    const { cambio, desde, quita } = await alQuitar(tx, base, i.frecuenciaId, now);
    const ids = quita.sueldos.map((s) => s.id);
    if (!losMismos(i.vioSueldos, ids)) throw new NominaError('CAMBIO', quita);
    await tx.delete(nominaFrecuencia).where(eq(nominaFrecuencia.id, cambio.id));
    if (ids.length > 0) await tx.delete(nominaSueldo).where(inArray(nominaSueldo.id, ids));
    if (quita.escritos.length > 0) await tx.delete(nominaSueldoPeriodo).where(inArray(nominaSueldoPeriodo.id, quita.escritos));
    const nombres = nombresDe(base);
    const de = cambio.coachId && nombres.get(cambio.coachId);
    const que = !de ? `el cambio de todas a ${cambio.cada}` : cambio.cada === 'la_de_todas' ? `el regreso de ${de} al periodo de todas` : `que ${de} fuera por ${cambio.cada}`;
    await anotarVarios(tx, e, [
      ['nomina.frecuencia_quitar', cambio.id, `Quitó ${que}, que empezaba el ${diaDeMes(desde)}`],
      ...quita.sueldos.map((x): Anotacion => {
        const s = base.sueldos.find((y) => y.id === x.id)!;
        return ['nomina.sueldo_quitar', x.id, `Quitó el sueldo de ${x.nombre} por ${s.cada}, ${pesos(x.cents)} desde el ${s.desde === null ? 'primer periodo' : diaDeMes(s.desde)}, al quitar ese cambio`];
      }),
      ...quita.escritos.map((id): Anotacion => {
        const x = base.escritos.find((y) => y.id === id)!;
        return ['nomina.sueldo_periodo_quitar', id, `Quitó lo escrito para ${nombres.get(x.coachId)} ${delAl(x)}, ${pesos(x.cents)}${x.motivo ? ` («${x.motivo}»)` : ''}, al quitar ese cambio`];
      }),
    ]);
    return quita;
  });
}

export type Comparado = { periodo: PeriodoN; hoyCents: number; quedariaCents: number };
const AJUSTES: Record<keyof Ajustes, (valor: boolean) => string> = {
  contarFaltas: (v) => `Las que faltaron ya ${v ? '' : 'no '}cuentan para los bonos por alumnas`,
  pagarVacias: (v) => `Las clases sin alumnas ya ${v ? '' : 'no '}se pagan`,
};
const esAjuste = (k: string, v: unknown) => Object.hasOwn(AJUSTES, k) && typeof v === 'boolean';

/** Cada periodo sin cerrar con su total de hoy y el que quedaría. Los mismos que enseña `periodosAbiertos`, con una sola lectura. */
export async function verAjuste(db: Db, e: Equipo, i: Partial<Ajustes>, now: Date): Promise<Comparado[]> {
  puedeNomina(e, 'ver');
  exige(Object.entries(i).every(([k, v]) => esAjuste(k, v)));
  const base = await leerBase(db);
  const abiertos = abiertosHasta(base, now);
  if (abiertos.length === 0) return [];
  const datos = await leerDatos(db, rangoDe(abiertos));
  const otra: Base = { ...base, reglasNomina: { ...base.reglasNomina, ...i } };
  return abiertos.flatMap((p) => {
    const hoy = cuentaCon(base, p, datos);
    return hoy.coaches.length === 0 ? [] : [{ periodo: hoy.periodo, hoyCents: hoy.totalCents, quedariaCents: cuentaCon(otra, p, datos).totalCents }];
  });
}

/** También antes de empezar: en esa pantalla ya se escogen. `vio`: cómo estaba en la pantalla. */
export async function ponerAjuste(db: Db, e: Equipo, i: { ajuste: keyof Ajustes; valor: boolean; vio: boolean }, now: Date): Promise<void> {
  puedeNomina(e, 'editar');
  exige(esAjuste(i.ajuste, i.valor));
  await enNomina(db, async (tx) => {
    const valor = (await getReglasNomina(tx))[i.ajuste];
    if (valor !== i.vio) throw new NominaError('CAMBIO', { valor });
    if (valor === i.valor) throw new NominaError('SIN_CAMBIOS');
    await guardarReglas(tx, e, { [i.ajuste]: i.valor }, now);
    await anotar(tx, e, 'nomina.ajuste', null, AJUSTES[i.ajuste](i.valor));
  });
}
