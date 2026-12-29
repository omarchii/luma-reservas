import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import type { Db, Tx } from '@/db';
import { nominaCierre, nominaCierreCoach, nominaCierreRenglon } from '@/db/schema';
import { isRealDate, studioDate } from '@/lib/booking/time';
import type { Equipo } from '@/lib/equipo/acceso';
import { joinEs } from '@/lib/text';
import { puedeNomina } from './acceso';
import { enNomina } from './candado';
import { NominaError } from './errores';
import { anterioresAbiertos, coachesCon, cuentaCon, cuentaDePeriodo, frenosDePeriodo, leerBase, type Base } from './leer';
import { antesDelTope, claveDe } from './periodos';
import { anotar, delAl, pesos } from './textos';
import type { CuentaPeriodo, Freno, PeriodoN } from './tipos';

export type AlCerrar =
  | { estado: 'cerrado'; cierreId: string; totalCents: number }
  | { estado: 'ya_cerrado'; cierreId: string; por: string; cuando: string; totalCents: number; vioCents: number }
  | { estado: 'cambio'; totalCents: number; coaches: { coachId: string; nombre: string; antes: number | null; ahora: number | null }[] }
  | { estado: 'frenado'; frenos: Freno[] };

const dia = z.string().refine(isRealDate);
const ENTRADA = z.object({
  id: z.guid().toLowerCase(),
  periodo: z.object({ desde: dia, hasta: dia, cada: z.enum(['semana', 'quincena']), corto: z.boolean() }),
  vio: z.record(z.guid(), z.int()),
});

const nombreDe = (p: PeriodoN) => `la ${p.cada} ${delAl(p)}`;

/** Coach por coach, no solo el total: dos cambios que se compensan también se enseñan. Sin ella de un lado, `null`. */
function loQueCambio(base: Base, cuenta: CuentaPeriodo, vio: Readonly<Record<string, number>>) {
  const antes = new Map(Object.entries(vio));
  const ahora = new Map(cuenta.coaches.map((c) => [c.coachId, c.totalCents]));
  if ([...antes.keys()].some((id) => !base.coaches.some((c) => c.id === id))) throw new NominaError('DATOS');
  return base.coaches
    .map((c) => ({ coachId: c.id, nombre: c.nombre, antes: antes.get(c.id) ?? null, ahora: ahora.get(c.id) ?? null }))
    .filter((c) => c.antes !== c.ahora);
}

type Quien = { por: string; porId: string; createdAt: Date };
const filaDelCierre = (id: string, quien: Quien, { periodo: { desde, hasta, cada, corto }, totalCents, ajustes: { contarFaltas, pagarVacias }, reglas }: CuentaPeriodo): typeof nominaCierre.$inferInsert =>
  ({ id, desde, hasta, cada, corto, totalCents, contarFaltas, pagarVacias, reglas, ...quien });

/** La foto de un periodo: cada coach con algún renglón y sus renglones en su orden. Ya no cambia (disparadores de la 0035). */
async function guardarFoto(tx: Tx, cierreId: string, quien: Quien, cuenta: CuentaPeriodo): Promise<void> {
  await tx.insert(nominaCierre).values(filaDelCierre(cierreId, quien, cuenta));
  const conAlgo = cuenta.coaches.filter((c) => c.renglones.length > 0);
  if (conAlgo.length === 0) return;
  const filas = await tx
    .insert(nominaCierreCoach)
    .values(
      conAlgo.map(({ coachId, nombre, sueldoCents, clasesCents, reglasCents, bonosCents, ajustesCents, totalCents, clases, suplencias }) => ({
        cierreId, coachId, nombre, sueldoCents, clasesCents, reglasCents, bonosCents, ajustesCents, totalCents, clases, suplencias,
      })),
    )
    .returning({ id: nominaCierreCoach.id, coachId: nominaCierreCoach.coachId });
  const filaDe = new Map(filas.map((f) => [f.coachId, f.id]));
  await tx.insert(nominaCierreRenglon).values(
    conAlgo.flatMap((c) =>
      c.renglones.map((r, lugar) => ({ cierreCoachId: filaDe.get(c.coachId)!, lugar, clave: r.clave, claseId: r.tipo === 'clase' ? r.clase.id : null, cents: r.cents, datos: r }))),
  );
}

/** `id`: el envío, que queda de id del cierre. `vio`: el total de cada coach que se estaba viendo. */
export async function cerrarPeriodo(db: Db, e: Equipo, i: { id: string; periodo: PeriodoN; vio: Record<string, number> }, now: Date): Promise<AlCerrar> {
  puedeNomina(e, 'editar');
  const entrada = ENTRADA.safeParse(i);
  if (!entrada.success || !antesDelTope(entrada.data.periodo.desde, studioDate(now))) throw new NominaError('DATOS');
  const { id, periodo, vio } = entrada.data;
  return enNomina(db, async (tx): Promise<AlCerrar> => {
    const base = await leerBase(tx);
    const cerrado = base.cierres.find((c) => claveDe(c.periodo) === claveDe(periodo));
    if (cerrado) {
      const [c] = await tx.select().from(nominaCierre).where(eq(nominaCierre.id, cerrado.id));
      if (c.id === id) return { estado: 'cerrado', cierreId: id, totalCents: c.totalCents };
      return { estado: 'ya_cerrado', cierreId: c.id, por: c.por, cuando: c.createdAt.toISOString(), totalCents: c.totalCents, vioCents: Object.values(vio).reduce((n, x) => n + x, 0) };
    }
    // Ese envío ya cerró otro periodo.
    if (base.cierres.some((c) => c.id === id)) throw new NominaError('CAMBIO');

    // Sin empezar nadie tiene periodos: eso lo dice su freno.
    if (base.cal && coachesCon(base, periodo).length === 0) throw new NominaError('NO_EXISTE');
    const cuenta = await cuentaDePeriodo(tx, base, periodo, now);
    const frenos = await frenosDePeriodo(tx, base, cuenta, now);
    if (frenos.length > 0) return { estado: 'frenado', frenos };
    const coaches = loQueCambio(base, cuenta, vio);
    if (coaches.length > 0) return { estado: 'cambio', totalCents: cuenta.totalCents, coaches };

    const { enBlanco } = await anterioresAbiertos(tx, base, periodo);
    const quien = { por: e.name, porId: e.id, createdAt: now };
    await guardarFoto(tx, id, quien, cuenta);
    // Después del principal: su llave le apunta.
    if (enBlanco.length > 0) {
      const vacio = { clases: [], bonos: [], deCerrados: [] };
      await tx.insert(nominaCierre).values(enBlanco.map((p) => ({ ...filaDelCierre(randomUUID(), quien, cuentaCon(base, p, vacio)), juntoCon: id })));
    }
    const tambien = enBlanco.length > 0 ? `. También, en $0: ${joinEs(enBlanco.map(nombreDe))}` : '';
    await anotar(tx, e, 'nomina.cerrar', id, `Cerró el pago a coaches de ${nombreDe(cuenta.periodo)}: ${pesos(cuenta.totalCents)}${tambien}`);
    return { estado: 'cerrado', cierreId: id, totalCents: cuenta.totalCents };
  }, { instante: true });
}
