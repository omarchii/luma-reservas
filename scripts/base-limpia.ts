/**
 * pnpm base:limpia [--conservar <correo>]… [--pago-de-prueba <id>]… [--aviso-de-prueba <id>]… [--otra-vez] [--produccion]
 * pnpm base:limpia --aplicar --codigo <código del seco> [las mismas opciones]
 *
 * La base limpia de antes de abrir (research/revisiones/apertura-estado.md, «Plan › A»). Sin `--aplicar` es el seco: solo lee
 * y da un código. Con `--aplicar` pide ese código y escribir SI, y borra en una sola transacción (`aplicarLimpieza`).
 *
 * Si la base no es local, se niega sin `--produccion`, también en el seco y antes de abrir cualquier conexión. Lo que
 * imprime son conteos, clases y ids de pagos: nunca el nombre ni el correo de una alumna.
 */
import './_env';
import { parseArgs } from 'node:util';
import { closeDb, db } from '@/db';
import { consultarAvisosEnConekta, consultarEnConekta } from '@/lib/apertura/consulta-conekta';
import { ErrorLimpieza, aplicarLimpieza, cuandoSeHizo, cuidarConexion, diaYHora, horaDeLaBase, loNuevo, pesos, renglonDeDinero, seCortoLaConexion, verSeco, type Opciones, type Seco } from '@/lib/apertura/limpieza';
import { laBase, salirConError } from './acuity-comun';
import { confirmar } from './confirmar';

const USO = [
  'Uso: pnpm base:limpia [opciones]',
  '',
  'Deja la base lista para abrir: borra las alumnas de prueba, sus reservas, sus ventas y las clases pasadas.',
  'Sin --aplicar no borra nada: enseña qué se iría y da un código.',
  '',
  '  --aplicar                  Borra de verdad. Pide el código del seco y escribir SI.',
  '  --codigo <código>          El código que dio el seco.',
  '  --conservar <correo>       Una alumna que se queda con su cuenta y sus datos. Sus reservas, paquetes y compras',
  '                             de prueba sí se van. Se puede repetir.',
  '  --pago-de-prueba <id>      Un pago real con que se probó Conekta. Solo se borra si Conekta confirma que ya se',
  '                             devolvió completo, o que nunca se cobró y ya no se puede cobrar. Se puede repetir.',
  '  --aviso-de-prueba <id>     Un aviso de dinero de Conekta que no es de ningún pago de aquí y que detiene la limpieza.',
  '                             El id es el que sale al negarse. Solo se borra si Conekta confirma que su orden no existe,',
  '                             que ya se devolvió completa, o que nunca se cobró y ya no se puede cobrar. Se puede repetir.',
  '  --otra-vez                 Si la limpieza ya se hizo y después entró alguien: enseña cuántas alumnas, ventas y',
  '                             reservas se borrarían y pide escribir BORRAR DE NUEVO. Con dinero de caja nuevo, se niega.',
  '  --produccion               Obligatorio si la base no es la de esta computadora; con la de esta computadora, se niega.',
  '  --help                     Esta ayuda.',
  '',
  'A producción se entra con railway run y la dirección pública, nunca con un túnel a localhost: parecería la base de esta',
  'computadora y no pediría --produccion.',
].join('\n');
const FRASE_OTRA_VEZ = 'BORRAR DE NUEVO';
const NO_ES_LOCAL = 'La base no es local: agrega --produccion si de verdad es la de producción.';
const ES_LOCAL = 'Pusiste --produccion y la base es la de esta computadora: para limpiar la de producción falta railway run; para limpiar esta, quita --produccion.';

const renglones = (titulo: string, filas: string[]) => (filas.length > 0 ? ['', titulo, ...filas.map((f) => `  · ${f}`)] : []);

/** Antes de abrir son todas de cuentas de prueba: con una marca, esa persona no podría tomar su clase muestra de verdad. */
function marcas({ marcasDeMuestra: m }: Seco): string[] {
  if (m === null) return ['Marcas de «ya tomó la clase muestra» de cuentas de prueba borradas: hay, y no se pudieron contar.'];
  if (m.correos + m.celulares === 0) return [];
  return [`Marcas de «ya tomó la clase muestra» de cuentas de prueba borradas: ${m.correos} de correo y ${m.celulares} de celular.`];
}

/** Lo que imprime el seco. */
function informe(s: Seco): string[] {
  const seVan = s.tablas.filter((t) => t.que !== 'queda');
  // Conekta la manda para probar la dirección: se dice, para que nadie la busque entre los pagos.
  const pruebas = s.avisosDePrueba > 0 ? ` (${s.avisosDePrueba} ${s.avisosDePrueba === 1 ? 'aviso' : 'avisos'} de prueba del webhook)` : '';
  const delPago = s.avisosDelPago.map((a) => `${a.tipo}: ${a.avisos}`).join(', ');
  const out = [
    ...renglones('SE VA:', [
      ...seVan.filter((t) => t.van > 0 && t.tabla !== 'system_state').map((t) => `${t.nombre}: ${t.van}${t.tabla === 'gateway_event' ? pruebas : ''}`),
      ...marcas(s),
    ]),
    ...renglones('AVISOS QUE LA APP NO RECONOCE Y SON DE LA ORDEN DE UN PAGO NOMBRADO (se van con él):', delPago ? [delPago] : []),
    ...renglones('DINERO QUE SE VA, por forma de pago (y en cuántos):', s.dinero.map(renglonDeDinero)),
    ...(s.yaSeHizo ? renglones('ALUMNAS QUE SE VAN, por la hora de su alta (de Cancún):', s.altas) : []),
    ...renglones('SE QUEDA:', [
      ...seVan.filter((t) => t.quedan > 0 && t.tabla !== 'cash_cut' && t.tabla !== 'cash_cut_line').map((t) => (t.tabla === 'class_session' ? `Clases futuras, tal como están: ${t.quedan}` : t.tabla === 'audit_log' ? `Bitácora de ajustes, equipo y horario: ${t.quedan}` : `${t.nombre}: ${t.quedan}`)),
      ...s.tablas.filter((t) => t.que === 'queda' && t.quedan > 0 && t.tabla !== 'folio_counter').map((t) => `${t.nombre}: ${t.quedan}`),
    ]),
    ...renglones('VUELVE A EMPEZAR:', [
      `Folios: el siguiente recibo de pago es el ${s.folios.pago} y el de devolución el ${s.folios.devolucion}; los dos vuelven al 1.`,
      `Corte de arranque: se queda, en ceros${s.arranqueCents !== 0 ? ` (trae ${pesos(s.arranqueCents)} de ventas de prueba)` : ''}.`,
    ]),
    ...renglones('REVISA ESTAS CLASES FUTURAS (se quedan así; si alguna es de prueba, arréglala antes en el panel):', s.clasesPorVer),
  ];
  if (s.conservadas > 0) {
    out.push('', `Cuentas de alumna que se quedan: ${s.conservadas}. Conservan sus datos, su salud, sus notas y su forma de entrar; sus reservas, paquetes, compras y avisos de prueba se van.`);
  }
  return out;
}

function leerOpciones() {
  try {
    return parseArgs({
      options: {
        aplicar: { type: 'boolean' },
        codigo: { type: 'string' },
        conservar: { type: 'string', multiple: true },
        'pago-de-prueba': { type: 'string', multiple: true },
        'aviso-de-prueba': { type: 'string', multiple: true },
        'otra-vez': { type: 'boolean' },
        produccion: { type: 'boolean' },
        help: { type: 'boolean', short: 'h' },
      },
    }).values;
  } catch {
    throw new ErrorLimpieza(['Hay una opción que no se conoce o a la que le falta su valor.', '', USO]);
  }
}

/** La hora de la limpieza, si ya se mandó borrar: desde aquí, una conexión cortada no deja saber si alcanzó a guardarse. */
let aplicando: Date | null = null;

async function main() {
  const v = leerOpciones();
  if (v.help) {
    console.log(USO);
    return;
  }
  const codigo = v.codigo?.trim() ?? '';
  if (v.aplicar && !codigo) throw new ErrorLimpieza(['Falta --codigo: corre primero el seco (sin --aplicar) y copia el código que da.']);
  if (!v.aplicar && codigo) throw new ErrorLimpieza(['--codigo va junto con --aplicar.']);
  if ((v.conservar ?? []).some((x) => !x.trim())) throw new ErrorLimpieza(['Hay un --conservar sin correo.']);
  if ((v['pago-de-prueba'] ?? []).some((x) => !x.trim())) throw new ErrorLimpieza(['Hay un --pago-de-prueba sin id.']);
  if ((v['aviso-de-prueba'] ?? []).some((x) => !x.trim())) throw new ErrorLimpieza(['Hay un --aviso-de-prueba sin id.']);
  const o: Opciones = { conservar: v.conservar ?? [], pagosDePrueba: v['pago-de-prueba'] ?? [], avisosDePrueba: v['aviso-de-prueba'] ?? [], otraVez: v['otra-vez'] ?? false };

  // Antes de abrir conexión: ¿es la base local?
  const base = laBase();
  if (!base.local && !v.produccion) throw new ErrorLimpieza([NO_ES_LOCAL]);
  // Al revés, sin `railway run` se limpiaría la de aquí y parecería que ya quedó la de producción.
  if (base.local && v.produccion) throw new ErrorLimpieza([ES_LOCAL, 'No se cambió nada.']);

  cuidarConexion(db);
  try {
    // Una sola lectura: el seco, lo que se le pregunta a Conekta y la limpieza usan la misma hora.
    const ahora = await horaDeLaBase(db);
    const consultar = consultarEnConekta(process.env, fetch, () => ahora);
    const consultarAvisos = consultarAvisosEnConekta(process.env, fetch, () => ahora);
    const s = await verSeco(db, o, ahora, consultar, consultarAvisos);
    console.log(`Base: ${base.nombre}`);
    console.log(`Hora de la base: ${diaYHora(ahora)}, de Cancún. Las clases que empezaron antes se van.`);
    if (s.yaSeHizo) console.log(`${cuandoSeHizo(s.yaSeHizo)}.`);
    console.log(informe(s).join('\n'));
    console.log('');
    if (s.codigo === null) throw new ErrorLimpieza(['NO SE PUEDE LIMPIAR:', ...s.impedimentos, 'No se cambió nada.']);
    for (const p of s.pagos) console.log(`Pago de prueba ${p.id}: Conekta confirmó que ${p.sePuede === 'devuelto' ? 'se devolvió completo' : 'nunca se cobró y ya no se puede cobrar'}.`);
    for (const a of s.avisosNombrados) console.log(`Aviso de prueba ${a.id} (${a.tipo}): Conekta confirmó que su orden ${a.sePuede === 'no_existe' ? 'no existe' : a.sePuede === 'devuelto' ? 'se devolvió completa' : 'nunca se cobró y ya no se puede cobrar'}.`);
    if (o.otraVez && s.yaSeHizo) console.log(`OJO: la limpieza ya se había hecho. Ahora se borraría lo que entró después: ${loNuevo(s.yaSeHizo)}.`);
    if (!v.aplicar) {
      console.log('No se cambió nada: esto es el seco.');
      console.log(`Código: ${s.codigo}`);
      return;
    }
    if (s.codigo !== codigo) throw new ErrorLimpieza(['Ese código no es el de ahora: algo cambió desde el seco (o se copió mal). Revisa lo de arriba y usa el código de un seco nuevo.', 'No se cambió nada.']);

    console.log('Esto no se puede deshacer: solo volviendo al respaldo.');
    // Repetirla borra a alguien que entró después: un SI de costumbre no alcanza.
    const frase = o.otraVez ? FRASE_OTRA_VEZ : 'SI';
    if (!(await confirmar(`Escribe ${frase} para borrar: `, frase))) throw new ErrorLimpieza(['No se cambió nada.']);
    aplicando = ahora;
    const r = await aplicarLimpieza(db, o, codigo, ahora, consultar, consultarAvisos);
    aplicando = null;
    console.log('Listo: la base quedó limpia y se comprobó antes de guardar.');
    console.log(`Folios en ${r.folios.pago} y ${r.folios.devolucion}. Clases futuras: ${r.tablas.find((t) => t.tabla === 'class_session')!.quedan}. Alumnas: ${r.tablas.find((t) => t.tabla === 'student')!.quedan}.`);
  } finally {
    await closeDb();
  }
}

/** Un error que no se esperaba: sin los datos de la consulta, que podrían traer un correo. */
function soloElMotivo(e: unknown): never {
  if (e instanceof ErrorLimpieza) return salirConError(e);
  if (seCortoLaConexion(e)) {
    if (!aplicando) return salirConError(new ErrorLimpieza(['Se cortó la conexión y todavía no se borraba nada. Vuelve a intentarlo.']));
    return salirConError(new ErrorLimpieza([
      'Se cortó la conexión. Corre el seco para ver si alcanzó a guardarse.',
      `Córrelo sin más opciones (en producción, solo con --produccion): si alcanzó, dice «La limpieza ya se hizo el …» con la hora de esta corrida, ${diaYHora(aplicando)}.`,
    ]));
  }
  const causa = (e as { cause?: unknown } | null)?.cause;
  const codigo = ((causa ?? e) as { code?: unknown } | null)?.code;
  // Candado que no se soltó a tiempo o dos transacciones que se estorban: Postgres deshizo la nuestra.
  if (codigo === '55P03' || codigo === '40P01') {
    return salirConError(new ErrorLimpieza(['Algo estaba usando la base y no se pudo apartar: puede ser la app, u otra limpieza que se quedó a medias (esa se suelta sola en un minuto). Espera un par de minutos y vuelve a intentarlo.', 'No se cambió nada.']));
  }
  if (codigo === '57014') return salirConError(new ErrorLimpieza(['Un paso tardó más de un minuto y la base lo canceló. Vuelve a intentarlo.', 'No se cambió nada.']));
  const motivo = causa instanceof Error ? causa.message : e instanceof Error ? e.message.split('\n')[0] : 'sin detalle';
  return salirConError(new ErrorLimpieza([`Falló: ${motivo}`, 'Corre otra vez el seco para ver cómo está la base antes de seguir.']));
}

main().catch(soloElMotivo);
