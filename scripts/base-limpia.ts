/**
 * pnpm base:limpia [--conservar <correo>]… [--pago-de-prueba <id>]… [--otra-vez] [--produccion]
 * pnpm base:limpia --aplicar --codigo <código del seco> [las mismas opciones]
 *
 * La base limpia de antes de abrir (research/revisiones/apertura-estado.md, «Plan › A»). Sin `--aplicar` es el seco: solo lee
 * y da un código. Con `--aplicar` pide ese código y escribir SI, y borra en una sola transacción (`aplicarLimpieza`).
 *
 * Si la base no es local, se niega sin `--produccion`, también en el seco y antes de abrir cualquier conexión. Lo que
 * imprime son conteos, clases y ids de pagos: nunca el nombre ni el correo de una alumna.
 */
import './_env';
import { createInterface } from 'node:readline/promises';
import { parseArgs } from 'node:util';
import { closeDb, db } from '@/db';
import { consultarEnConekta } from '@/lib/apertura/consulta-conekta';
import { ErrorLimpieza, aplicarLimpieza, loNuevo, verSeco, type Opciones, type Seco } from '@/lib/apertura/limpieza';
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
  '  --otra-vez                 Si la limpieza ya se hizo y después entró alguien: enseña cuántas alumnas, ventas y',
  '                             reservas se borrarían y pide escribir BORRAR DE NUEVO.',
  '  --produccion               Obligatorio si la base no es la de esta computadora.',
  '  --help                     Esta ayuda.',
].join('\n');
const FRASE_OTRA_VEZ = 'BORRAR DE NUEVO';
const NO_ES_LOCAL = 'La base no es local: agrega --produccion si de verdad es la de producción.';

const pesos = (cents: number) => `$${(cents / 100).toFixed(2)}`;
const renglones = (titulo: string, filas: string[]) => (filas.length > 0 ? ['', titulo, ...filas.map((f) => `  · ${f}`)] : []);

/** Lo que imprime el seco. */
function informe(s: Seco): string[] {
  const seVan = s.tablas.filter((t) => t.que !== 'queda');
  const out = [
    ...renglones('SE VA:', seVan.filter((t) => t.van > 0).map((t) => `${t.nombre}: ${t.van}`)),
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
        'otra-vez': { type: 'boolean' },
        produccion: { type: 'boolean' },
        help: { type: 'boolean', short: 'h' },
      },
    }).values;
  } catch {
    throw new ErrorLimpieza(['Hay una opción que no se conoce o a la que le falta su valor.', '', USO]);
  }
}

/** Repetir la limpieza borra a alguien que entró después: un SI de costumbre no alcanza. */
async function escribio(frase: string): Promise<boolean> {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  try {
    return (await rl.question(`Escribe ${frase} para borrar: `)).trim() === frase;
  } finally {
    rl.close();
  }
}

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
  const o: Opciones = { conservar: v.conservar ?? [], pagosDePrueba: v['pago-de-prueba'] ?? [], otraVez: v['otra-vez'] ?? false };

  // Antes de abrir conexión: ¿es la base local?
  const base = laBase();
  if (!base.local && !v.produccion) throw new ErrorLimpieza([NO_ES_LOCAL]);

  try {
    const consultar = consultarEnConekta();
    const s = await verSeco(db, o, new Date(), consultar);
    console.log(`Base: ${base.nombre}`);
    console.log(informe(s).join('\n'));
    console.log('');
    if (s.codigo === null) throw new ErrorLimpieza(['NO SE PUEDE LIMPIAR:', ...s.impedimentos, 'No se cambió nada.']);
    for (const p of s.pagos) console.log(`Pago de prueba ${p.id}: Conekta confirmó que ${p.sePuede === 'devuelto' ? 'se devolvió completo' : 'nunca se cobró y ya no se puede cobrar'}.`);
    if (o.otraVez && s.yaSeHizo) console.log(`OJO: la limpieza ya se había hecho. Ahora se borraría lo que entró después: ${loNuevo(s.yaSeHizo)}.`);
    if (!v.aplicar) {
      console.log('No se cambió nada: esto es el seco.');
      console.log(`Código: ${s.codigo}`);
      return;
    }
    if (s.codigo !== codigo) throw new ErrorLimpieza(['Ese código no es el de ahora: algo cambió desde el seco (o se copió mal). Revisa lo de arriba y usa el código de un seco nuevo.', 'No se cambió nada.']);

    console.log('Esto no se puede deshacer: solo volviendo al respaldo.');
    if (!(o.otraVez ? await escribio(FRASE_OTRA_VEZ) : await confirmar('Escribe SI para borrar: '))) throw new ErrorLimpieza(['No se cambió nada.']);
    const r = await aplicarLimpieza(db, o, codigo, new Date(), consultar);
    console.log('Listo: la base quedó limpia y se comprobó antes de guardar.');
    console.log(`Folios en ${r.folios.pago} y ${r.folios.devolucion}. Clases futuras: ${r.tablas.find((t) => t.tabla === 'class_session')!.quedan}. Alumnas: ${r.tablas.find((t) => t.tabla === 'student')!.quedan}.`);
  } finally {
    await closeDb();
  }
}

/** Un error que no se esperaba: sin los datos de la consulta, que podrían traer un correo. */
function soloElMotivo(e: unknown): never {
  if (e instanceof ErrorLimpieza) return salirConError(e);
  const causa = (e as { cause?: unknown } | null)?.cause;
  const codigo = ((causa ?? e) as { code?: unknown } | null)?.code;
  // Candado que no se soltó a tiempo o dos transacciones que se estorban: Postgres deshizo la nuestra.
  if (codigo === '55P03' || codigo === '40P01') return salirConError(new ErrorLimpieza(['La app estaba usando la base y no se pudo apartar. Espera un minuto y vuelve a intentarlo.', 'No se cambió nada.']));
  const motivo = causa instanceof Error ? causa.message : e instanceof Error ? e.message.split('\n')[0] : 'sin detalle';
  return salirConError(new ErrorLimpieza([`Falló: ${motivo}`, 'Corre otra vez el seco para ver cómo está la base antes de seguir.']));
}

main().catch(soloElMotivo);
