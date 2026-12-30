/**
 * pnpm alumna:borrar --correo <correo> [--ver-motivos] [--renuncia-a-clases] [--produccion]
 * pnpm alumna:borrar --correo <correo> --aplicar --codigo <código del seco> [--renuncia-a-clases] [--produccion]
 *
 * Borra los datos de una alumna que lo pide (`src/lib/apertura/borrar-alumna.ts`). Sin `--aplicar` solo lee: dice qué se
 * borra, qué se queda sin nombre, qué reservas se cancelan, qué lo detiene y el código para aplicarlo. Nunca imprime nada
 * de salud ni la nota del equipo, ni lo que diga un texto escrito a mano: solo dónde está, para leerlo en el panel. La
 * única excepción se pide: en el seco, `--ver-motivos` enseña cómo están y cómo quedan los motivos del pago a coaches que
 * cambian, porque después no se pueden regresar. Un motivo puede decir algo de salud. El código es el mismo con y sin ella.
 *
 * Ya confirmado, imprime primero lo que falta a mano (no se puede volver a correr con su correo) y después comprueba por su
 * id que no quedó nada de lo que se tenía que ir; si quedó algo, lo dice y sale con error.
 *
 * Si la base no es local (por su host, o porque se corre con `USAR_URL_PUBLICA=1`), se niega sin `--produccion` antes de
 * abrir cualquier conexión. Aplicar pide escribir SI.
 */
import './_env';
import { parseArgs } from 'node:util';
import { closeDb, db } from '@/db';
import { errorSummary } from '@/lib/alumna/safe-log';
import { borrarAlumna, buscarRestos, loQueQuedo, NO_ESTA, planBorrarAlumna, queSeBusca, type PlanBorrar, type PorLeer, type Resto } from '@/lib/apertura/borrar-alumna';
import { dayLabelShort } from '@/lib/booking/time';
import { UserFacingError } from '@/lib/errors';
import { laBase } from './acuity-comun';
import { confirmar } from './confirmar';

const USO = [
  'Uso: pnpm alumna:borrar --correo <correo> [--ver-motivos] [--renuncia-a-clases] [--produccion]',
  '     pnpm alumna:borrar --correo <correo> --aplicar --codigo <código del seco> [--renuncia-a-clases] [--produccion]',
  '',
  'Sin --aplicar solo lee: dice qué pasaría y da el código.',
  '--ver-motivos: solo en el seco; enseña cómo están y cómo quedan los motivos del pago a coaches que cambian. Puede salir algo de salud.',
  '--renuncia-a-clases: renunció a las clases que le quedan, o ya se le devolvió su dinero.',
  '--produccion: hace falta si la base no es la de esta computadora.',
].join('\n');
const NO_ES_LOCAL = 'La base no es local: agrega --produccion si de verdad es la de producción.';

const n = (cuantos: number, uno: string, varios: string) => `${cuantos} ${cuantos === 1 ? uno : varios}`;

const dondeLeer = (x: Pick<PorLeer, 'que' | 'cuando'>) => `- ${x.que} · ${x.cuando}`;
/** Los textos del pago a coaches donde su nombre puede quedarse, con lo que se puede hacer con cada uno. */
const losQueSiguen = (encabezado: string, x: PorLeer[]): string[] => {
  const siguen = x.filter((y) => y.pago === 'sigue');
  return siguen.length === 0 ? [] : [`${encabezado}: puede ser de otra persona, un lugar, una fecha o una palabra cualquiera.`, ...siguen.map((y) => `${dondeLeer(y)}${y.fijo ? ` (${y.fijo})` : ''}`)];
};
const noSiguen = (x: PorLeer[]) => x.filter((y) => y.pago !== 'sigue');

/** Los avisos de dinero que no se sabe de quién son, o nada. */
const losSueltos = (p: PlanBorrar): string[] =>
  p.avisosSueltos.length === 0
    ? []
    : ['Avisos de dinero de Conekta sin pago ligado y sin resolver. Aquí no se sabe de quién son, así que no detienen el borrado: búscalos en Conekta por su id, por si alguno es suyo.', ...p.avisosSueltos.map((a) => `- ${a.id} · ${a.tipo} · ${a.cuando}`)];

function elSeco(p: PlanBorrar, verMotivos: boolean): string[] {
  const l = [
    `Alumna: ${p.nombre || '(sin nombre)'} · ${p.correo}`,
    '',
    'Se borra:',
    '- Nombre, correo, celular, cumpleaños, foto y contacto de emergencia.',
    '- Lo de salud y la nota del equipo, si tiene.',
    `- Cómo entra (contraseña, Google y códigos), ${n(p.seBorra.sesiones, 'sesión', 'sesiones')}, ${n(p.seBorra.aparatos, 'aparato', 'aparatos')} y ${n(p.seBorra.avisos, 'aviso', 'avisos')}.`,
    ...(p.seBorra.notas > 0 ? [`- ${n(p.seBorra.notas, 'nota escrita', 'notas escritas')} a mano sobre su dinero y sus paquetes: en su lugar queda «[borrado]».`] : []),
    ...(p.seBorra.delPago > 0 ? [`- Su nombre en ${n(p.seBorra.delPago, 'texto', 'textos')} del pago a coaches (motivos, notas y bitácora), también de periodos ya cerrados. Ninguna cantidad ni fecha cambia.`] : []),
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
  if (noSiguen(p.porLeer).length > 0) l.push('', 'Textos escritos a mano que pueden hablar de ella, de su salud o de otra persona. Se les quita su nombre cuando se reconoce; lo demás se queda: léelos en el panel.', ...noSiguen(p.porLeer).map(dondeLeer));
  if (p.comoQueda.length > 0) {
    const uno = p.comoQueda.length === 1;
    l.push('', `${uno ? 'Cambia' : 'Cambian'} ${n(p.comoQueda.length, 'motivo', 'motivos')} del pago a coaches, y después no se ${uno ? 'puede' : 'pueden'} regresar:`);
    l.push(...p.comoQueda.flatMap((x) => [dondeLeer(x), ...(verMotivos ? [`    está:  «${x.antes}»`, `    queda: «${x.despues}»`] : [])]));
    l.push(verMotivos ? 'Si alguno no habla de ella, no apliques.' : `Para leer cómo ${uno ? 'está y cómo queda' : 'están y cómo quedan'}, corre lo mismo sin --aplicar y con --ver-motivos. Puede enseñar en la consola algo de salud.`);
  }
  const siguen = losQueSiguen('Su nombre se queda en estos textos del pago a coaches, porque no es seguro que sea ella', p.porLeer);
  if (siguen.length > 0) l.push('', ...siguen, 'Si alguno es de ella y no dice que ya no se puede, corrígelo en el panel antes de aplicar y vuelve a correr esto. Lo que no se pueda corregir se queda así, igual que lo ya escrito en la bitácora.');
  if (p.avisosSueltos.length > 0) l.push('', ...losSueltos(p));
  return l;
}

const DONDE: Record<Resto['que'], string> = { correo: 'su correo', celular: 'su celular', nombre: 'su nombre completo' };

/** «su correo, su celular ni su nombre completo»: solo lo que de verdad se buscó. */
const loBuscado = (que: Resto['que'][]) => (que.length === 1 ? DONDE[que[0]] : `${que.slice(0, -1).map((q) => DONDE[q]).join(', ')} ni ${DONDE[que.at(-1)!]}`);

/** Lo que quedó después de borrar, en palabras. El recibo se dice aparte: así se decidió. */
function losRestos(restos: Resto[], buscado: Resto['que'][]): string[] {
  const esRecibo = (r: Resto) => r.tabla === 'receipt' && r.columna === 'snapshot' && r.que === 'nombre';
  const otros = restos.filter((r) => !esRecibo(r));
  const l = restos.filter(esRecibo).map((r) => `Su nombre se queda en ${n(r.n, 'recibo', 'recibos')}, como se decidió.`);
  if (!buscado.includes('nombre')) l.push('Su nombre no se buscó en toda la base, porque no tiene apellido y sería el de muchas.');
  if (otros.length === 0) return [...l, `Se buscó en ${restos.length > 0 ? 'el resto de' : 'toda'} la base y no quedó ${loBuscado(buscado)}.`];
  return [
    ...l,
    'Se buscó en toda la base y esto no se tocó, porque no se sabe si es suyo (puede ser otra persona con el mismo nombre, o una cuenta del equipo). Revísalo:',
    ...otros.map((r) => `- ${r.tabla}.${r.columna}: ${DONDE[r.que]}, en ${n(r.n, 'renglón', 'renglones')}`),
  ];
}

const A_MANO = [
  'Falta a mano: pedir que la borren en Conekta, revisar Resend, borrarla en Acuity mismo (en la cuenta del estudio) y quitarla de los archivos guardados en respaldos\\acuity.',
  'Si no se borra en Acuity, un archivo nuevo la traería otra vez al importarlo.',
  'Si algún día se restaura un respaldo de la base de antes de hoy, hay que volver a borrarla.',
];

/** Hasta dónde llegó: de eso depende qué se puede asegurar si algo falla. */
let fase: 'antes' | 'borrando' | 'borrada' = 'antes';

async function main() {
  let values;
  try {
    ({ values } = parseArgs({
      options: {
        correo: { type: 'string' },
        aplicar: { type: 'boolean' },
        codigo: { type: 'string' },
        'ver-motivos': { type: 'boolean' },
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
  const verMotivos = !!values['ver-motivos'];
  if (values.aplicar && verMotivos) throw new UserFacingError('--ver-motivos es solo para el seco: quítalo para aplicar.');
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
    console.log(elSeco(plan, verMotivos).join('\n'));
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
    fase = 'borrando';
    const r = await borrarAlumna(db, { correo, codigo, renuncia }, new Date());
    if (!r) {
      process.exitCode = 0;
      console.log(NO_ESTA);
      return;
    }
    // Ya está confirmado: de aquí en adelante, ningún error puede dar a entender que no se borró.
    fase = 'borrada';
    console.log(`Sí se borró. ${n(r.reservasCanceladas, 'reserva cancelada', 'reservas canceladas')}.`);
    // Lo que falta a mano va antes de comprobar: si ahí se corta la conexión, ya se imprimió.
    if (noSiguen(r.porLeer).length > 0) {
      console.log('Falta leer en el panel lo que se escribió a mano: puede hablar de ella, de su salud o de otra persona.');
      console.log(noSiguen(r.porLeer).map((x) => `${dondeLeer(x)}${!x.pago && r.notasPorRevisar.includes(x.cuando) ? ' (su nombre sigue ahí: en esa clase hay otra persona que se llama igual)' : ''}`).join('\n'));
    }
    const siguen = losQueSiguen('Su nombre puede seguir en estos textos del pago a coaches', r.porLeer);
    if (siguen.length > 0) console.log(siguen.join('\n'));
    if (plan.avisosSueltos.length > 0) console.log(losSueltos(plan).join('\n'));
    console.log(A_MANO.join('\n'));
    console.log('');
    try {
      const quedo = await loQueQuedo(db, r.studentId, plan);
      const restos = losRestos(await buscarRestos(db, plan), queSeBusca(plan));
      if (quedo.length > 0) {
        console.log('Sí se borró, pero no quedó limpio. Esto sigue en la base (alguien lo guardó a la vez), y hay que quitarlo antes de contestarle:');
        console.log(quedo.map((x) => `- ${x}`).join('\n'));
        console.log(`Su fila en \`student\`: ${r.studentId}`);
      } else console.log(`Listo: su fila quedó vacía, sin salud, nota del equipo, sesiones, formas de entrar, aparatos ni avisos.${r.porLeer.length > 0 ? ' Falta leer lo de arriba.' : ''}`);
      console.log(restos.join('\n'));
      if (quedo.length === 0) process.exitCode = 0;
    } catch (e) {
      console.log(`Sí se borró. Lo que falló fue comprobar si quedó algo de ella en la base (${errorSummary(e)}): no se sabe si quedó limpio.`);
    }
  } finally {
    await closeDb();
  }
}

function fallo(e: unknown): never {
  // Un error de la base trae la consulta con sus datos: de él solo se imprime el tipo.
  const que = errorSummary(e);
  if (fase === 'borrada') console.error(`Sí se borró. Lo que falló fue lo de después: ${que}`);
  else if (e instanceof UserFacingError) console.error(e.message);
  // Si se corta justo al confirmar, la base pudo haberlo guardado: no se asegura ni una cosa ni la otra.
  else if (fase === 'borrando') console.error(`No se sabe si se borró: corre otra vez sin --aplicar para verlo (${que}).`);
  else console.error(`Falló y no se borró nada: ${que}`);
  process.exit(1);
}
// Una conexión que se corta también avisa por fuera de la consulta (`pg`): sin esto, el proceso truena sin decir nada de ella.
process.on('uncaughtException', fallo);
main().catch(fallo);
