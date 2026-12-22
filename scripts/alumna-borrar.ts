/**
 * pnpm alumna:borrar --correo <correo> [--renuncia-a-clases] [--produccion]
 * pnpm alumna:borrar --correo <correo> --aplicar --codigo <código del seco> [--renuncia-a-clases] [--produccion]
 *
 * Borra los datos de una alumna que lo pide (`src/lib/apertura/borrar-alumna.ts`). Sin `--aplicar` solo lee: dice qué se
 * borra, qué se queda sin nombre, qué reservas se cancelan, qué lo detiene y el código para aplicarlo. Nunca imprime nada
 * de salud ni la nota del equipo.
 *
 * Si la base no es local (por su host, o porque se corre con `USAR_URL_PUBLICA=1`), se niega sin `--produccion` antes de
 * abrir cualquier conexión. Aplicar pide escribir SI.
 */
import './_env';
import { parseArgs } from 'node:util';
import { closeDb, db } from '@/db';
import { errorSummary } from '@/lib/alumna/safe-log';
import { borrarAlumna, buscarRestos, NO_ESTA, planBorrarAlumna, type PlanBorrar, type Resto } from '@/lib/apertura/borrar-alumna';
import { dayLabelShort } from '@/lib/booking/time';
import { UserFacingError } from '@/lib/errors';
import { laBase } from './acuity-comun';
import { confirmar } from './confirmar';

const USO = [
  'Uso: pnpm alumna:borrar --correo <correo> [--renuncia-a-clases] [--produccion]',
  '     pnpm alumna:borrar --correo <correo> --aplicar --codigo <código del seco> [--renuncia-a-clases] [--produccion]',
  '',
  'Sin --aplicar solo lee: dice qué pasaría y da el código.',
  '--renuncia-a-clases: renunció a las clases que le quedan, o ya se le devolvió su dinero.',
  '--produccion: hace falta si la base no es la de esta computadora.',
].join('\n');
const NO_ES_LOCAL = 'La base no es local: agrega --produccion si de verdad es la de producción.';

const n = (cuantos: number, uno: string, varios: string) => `${cuantos} ${cuantos === 1 ? uno : varios}`;

function elSeco(p: PlanBorrar): string[] {
  const l = [
    `Alumna: ${p.nombre || '(sin nombre)'} · ${p.correo}`,
    '',
    'Se borra:',
    '- Nombre, correo, celular, cumpleaños, foto y contacto de emergencia.',
    '- Lo de salud y la nota del equipo, si tiene.',
    `- Cómo entra (contraseña, Google y códigos), ${n(p.seBorra.sesiones, 'sesión', 'sesiones')}, ${n(p.seBorra.aparatos, 'aparato', 'aparatos')} y ${n(p.seBorra.avisos, 'aviso', 'avisos')}.`,
    ...(p.importadaDeAcuity ? ['- Su correo en el registro de lo importado de Acuity.'] : []),
    '',
    'Se queda sin su nombre («Alumna borrada»):',
    `- ${n(p.seQueda.ventas, 'venta', 'ventas')}, ${n(p.seQueda.pagos, 'pago', 'pagos')}, ${n(p.seQueda.paquetes, 'paquete', 'paquetes')} y ${n(p.seQueda.asistencias, 'clase pasada', 'clases pasadas')}.`,
    '- Sus recibos sí conservan su nombre.',
    '',
    p.reservas.length === 0 ? 'No tiene reservas por cancelar.' : 'Reservas que se cancelan (el lugar pasa a la lista de espera):',
    ...p.reservas.map((r) => `- ${r.cuando}${r.regresa ? '' : ' (ya es tarde: esa clase se usa de su paquete)'}`),
    ...(p.listas.length === 0 ? [] : ['Listas de espera de las que sale:', ...p.listas.map((x) => `- ${x.cuando}${x.ofrecida ? ' (tiene un lugar ofrecido: pasa a la siguiente)' : ''}`)]),
  ];
  if (p.muestra) l.push('', 'Ya tomó la clase muestra: se guarda una marca sin su nombre.');
  if (p.marcasConOtraClave) l.push('', 'Ojo: hay marcas de la clase muestra hechas con otra BETTER_AUTH_SECRET. Si estás en producción y no la cambiaste, no sigas: esta no es la clave del servidor.');
  if (p.recibosPorMandar > 0) l.push('', `${n(p.recibosPorMandar, 'recibo no se le ha mandado', 'recibos no se le han mandado')} por correo y ya no ${p.recibosPorMandar === 1 ? 'saldrá' : 'saldrán'}.`);
  if (p.sinUsar.length > 0) {
    l.push('', 'Clases sin usar que pierde:', ...p.sinUsar.map((x) => `- ${x.nombre}: ${x.quedan === null ? 'sin límite' : n(x.quedan, 'clase', 'clases')}, vence el ${dayLabelShort(x.vence)}`));
  }
  return l;
}

const DONDE: Record<Resto['que'], string> = { correo: 'su correo', celular: 'su celular', nombre: 'su nombre completo' };

/** Lo que quedó después de borrar, en palabras. El recibo se dice aparte: así se decidió. */
function losRestos(restos: Resto[]): string[] {
  const esRecibo = (r: Resto) => r.tabla === 'receipt' && r.columna === 'snapshot' && r.que === 'nombre';
  const otros = restos.filter((r) => !esRecibo(r));
  const l = restos.filter(esRecibo).map((r) => `Su nombre se queda en ${n(r.n, 'recibo', 'recibos')}, como se decidió.`);
  if (otros.length === 0) return [...l, 'Se buscó en toda la base y no quedó nada más de ella.'];
  return [
    ...l,
    'Se buscó en toda la base y esto no se tocó, porque no se sabe si es suyo (puede ser otra persona con el mismo nombre, o una cuenta del equipo). Revísalo:',
    ...otros.map((r) => `- ${r.tabla}.${r.columna}: ${DONDE[r.que]}, en ${n(r.n, 'renglón', 'renglones')}`),
  ];
}

const A_MANO = [
  'Falta a mano: pedir que la borren en Conekta, revisar Resend y quitarla de los archivos de Acuity guardados en respaldos\\acuity.',
  'Si algún día se restaura un respaldo de la base de antes de hoy, hay que volver a borrarla.',
];

async function main() {
  let values;
  try {
    ({ values } = parseArgs({
      options: {
        correo: { type: 'string' },
        aplicar: { type: 'boolean' },
        codigo: { type: 'string' },
        'renuncia-a-clases': { type: 'boolean' },
        produccion: { type: 'boolean' },
        help: { type: 'boolean', short: 'h' },
      },
    }));
  } catch {
    throw new UserFacingError(`No entendí las opciones.\n${USO}`);
  }
  if (values.help) {
    console.log(USO);
    return;
  }
  const correo = values.correo?.trim() ?? '';
  if (!correo) throw new UserFacingError(`Falta --correo.\n${USO}`);
  const codigo = values.codigo?.trim() ?? '';
  if (values.aplicar && !codigo) throw new UserFacingError('Falta --codigo: corre primero sin --aplicar y copia el código que imprime.');
  if (!values.aplicar && codigo) throw new UserFacingError('Con --codigo falta --aplicar.');
  // Antes de abrir conexión: ¿es la base local?
  const base = laBase();
  if (!base.local && !values.produccion) throw new UserFacingError(NO_ES_LOCAL);
  const renuncia = !!values['renuncia-a-clases'];

  try {
    const plan = await planBorrarAlumna(db, correo, new Date(), { renuncia });
    if (!plan) {
      console.log(NO_ESTA);
      return;
    }
    console.log(`Base: ${base.nombre}`);
    console.log(elSeco(plan).join('\n'));
    console.log('');
    if (plan.detiene.length > 0) throw new UserFacingError(['Todavía no se puede borrar:', ...plan.detiene.map((x) => `- ${x}`)].join('\n'));
    if (!values.aplicar) {
      console.log(`Código: ${plan.codigo}`);
      console.log('No se ha borrado nada. Para borrar, corre lo mismo con --aplicar --codigo y ese código.');
      return;
    }
    // Si la consola se cierra sin contestar, el proceso termina aquí: que no parezca que salió bien.
    process.exitCode = 1;
    if (!(await confirmar('Esto no se puede deshacer. Escribe SI para borrarla: '))) throw new UserFacingError('No se borró nada.');
    const r = await borrarAlumna(db, { correo, codigo, renuncia }, new Date());
    process.exitCode = 0;
    if (!r) {
      console.log(NO_ESTA);
      return;
    }
    // Ya está confirmado: de aquí en adelante, ningún error puede dar a entender que no se borró.
    console.log(`Listo: se borró. ${n(r.reservasCanceladas, 'reserva cancelada', 'reservas canceladas')}.`);
    if (r.notasPorRevisar.length > 0) {
      console.log('La nota de estas clases quizá habla de ella, pero hay otra persona con ese nombre: revísala en el panel.');
      console.log(r.notasPorRevisar.map((x) => `- ${x}`).join('\n'));
    }
    try {
      console.log(losRestos(await buscarRestos(db, plan)).join('\n'));
    } catch (e) {
      console.log(`Sí se borró. Lo que falló fue buscar si quedó algo en la base (${errorSummary(e)}).`);
    }
    console.log(A_MANO.join('\n'));
  } finally {
    await closeDb();
  }
}

main().catch((e: unknown) => {
  // Un error de la base trae la consulta con sus datos: de él solo se imprime el tipo.
  console.error(e instanceof UserFacingError ? e.message : `Falló y no se borró nada: ${errorSummary(e)}`);
  process.exit(1);
});
