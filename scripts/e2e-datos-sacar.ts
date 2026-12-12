import { randomUUID } from 'node:crypto';
import { and, asc, eq } from 'drizzle-orm';
import type { Db } from '../src/db';
import { account, booking, classSession, puesto, reformer, roleTemplate, student, user } from '../src/db/schema';
import { insertMember } from '../src/lib/accounts/service';
import { grantPackage } from '../src/lib/booking/packages';
import { addDays, studioDate, weekdayOf } from '../src/lib/booking/time';
import type { PermissionKey } from '../src/lib/permissions/catalog';
import { normalizarNombre } from '../src/lib/puestos/nombres';

/**
 * Los datos de las capturas de «¿Sacar de uso el reformer 4?» con datos de verdad (plan del reformer, T8): una clase llena
 * (cada reformer en uso con su reserva; la del 4 es de «Renata Mendoza»), así el 4 abre con una que no cabe (b); y
 * «Horario», un puesto con «Cambiar el horario y los reformers» y sin «Ver alumnas», con su cuenta (horario@prueba.mx, que
 * sí entra), que ve la misma hoja sin el nombre (bs). Solo con CAPTURAS_AJUSTES=1 y CAPTURAS_SACAR=1 (su propia variable:
 * la clase llena cambiaría los números de otras capturas de Ajustes). Correos de @prueba.mx.
 *
 * La clase es la primera de hoy + 9 (o del lunes, si cae en domingo): las alumnas no la ven todavía y no es la de las
 * capturas de Horario (hoy + 8).
 */
export async function prepararSacarCapturas(db: Db, hash: string, ahora: Date) {
  const permisos: PermissionKey[] = ['ajustes.ver', 'horario.editar'];
  await db.insert(puesto).values({ clave: 'p_horar00001', nombre: 'Horario', nombreComparar: normalizarNombre('Horario'), creadoAt: new Date(Date.UTC(2026, 11, 8, 11, 0)) });
  await db.insert(roleTemplate).values(permisos.map((permissionKey) => ({ role: 'p_horar00001', permissionKey })));
  const id = await insertMember(db, { name: 'Horario Prueba', email: 'horario@prueba.mx', role: 'p_horar00001' }, null);
  await db.insert(account).values({ id: randomUUID(), accountId: id, providerId: 'credential', userId: id, password: hash });
  await db.update(user).set({ emailVerified: true, updatedAt: new Date() }).where(eq(user.id, id));

  let fecha = addDays(studioDate(ahora), 9);
  if (weekdayOf(fecha) === 6) fecha = addDays(fecha, 1);
  const [clase] = await db
    .select({ id: classSession.id })
    .from(classSession)
    .where(and(eq(classSession.localDate, fecha), eq(classSession.status, 'programada')))
    .orderBy(asc(classSession.startsAt))
    .limit(1);
  const ocupados = new Set((await db.select({ id: booking.reformerId }).from(booking).where(and(eq(booking.classId, clase.id), eq(booking.status, 'reservada')))).map((r) => r.id));
  const enUso = await db.select({ id: reformer.id, number: reformer.number }).from(reformer).where(eq(reformer.inUse, true)).orderBy(asc(reformer.number));
  const NOMBRES: Record<number, [string, string]> = { 1: ['Inés', 'Ortega'], 2: ['Lucía', 'Fuentes'], 3: ['Paola', 'Salas'], 4: ['Renata', 'Mendoza'], 5: ['Ana', 'del Sol'] };
  const sistema = { kind: 'sistema' } as const;
  for (const r of enUso) {
    if (ocupados.has(r.id)) continue;
    const [name, lastName] = NOMBRES[r.number] ?? ['Alumna', `Lugar ${r.number}`];
    const alumnaId = randomUUID();
    await db.insert(student).values({ id: alumnaId, name, lastName, email: `llena-${r.number}@prueba.mx`, emailVerified: true, phone: `+52 998 215 ${String(100 + r.number).padStart(4, '0')}` });
    const packageId = await grantPackage(db, sistema, { studentId: alumnaId, typeKey: '8' }, ahora);
    await db.insert(booking).values({ studentId: alumnaId, classId: clase.id, reformerId: r.id, packageId, status: 'reservada' });
  }
}
