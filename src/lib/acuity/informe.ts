import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { ACUITY_MOTIVOS } from '@/db/schema/acuity';
import { dayLabelShort, dayMonth, laHora, studioDate, studioTime, timeLabel } from '@/lib/booking/time';
import { diaDeMes } from '@/lib/fechas-es';
import { escribirCsv } from './csv';
import { limpiarCorreo, type AlumnaPlan, type Par } from './cuentas';
import { ErrorAcuity } from './errores';
import type { DatosAcuity, Pendiente } from './formato';
import { hashDelPlan, type MotivoFuera, type Plan, type ReservaPlan } from './plan';
import { assertFueraDelRepo } from './rutas';

/**
 * El informe del seco (spec §10.1 y §16): lo que leen el usuario y recepción antes de la corrida real. Escribe en
 * `<carpeta>/informe-<AAAAMMDD-HHmm>/` el resumen, un CSV por lista y `plan.json` (el plan entero, con su `hash`, que
 * `acuity:aplicar` vuelve a leer con `leerPlan`). Solo escribe archivos; no toca la base. Los textos son para el usuario
 * y las dueñas: español llano, horas como en la app («8:00 AM») y días como «Lun 4 ene 2027».
 */

/** El nombre de cada motivo, para la columna `motivo` de `reservas-no-entran.csv`. */
export const NOMBRE_DEL_MOTIVO: Record<MotivoFuera, string> = {
  sin_clase: 'No hay clase a esa hora en LÜMA',
  llena: 'La clase está llena',
  regla_del_paquete: 'Su paquete no le alcanza',
  ya_tiene_lugar: 'Ya tenía lugar',
  ya_paso: 'La clase ya pasó',
  sin_pago: 'Sin paquete ni pago',
  codigo_ajeno: 'Usaba el paquete de otra persona',
  codigo_no_traido: 'Su paquete no se trajo',
  cuenta_no_traida: 'Su cuenta no se trajo',
};

/**
 * Qué hace recepción con cada reserva que no entra (plan T8 y spec §16, R3 y R5). `dueña` es el correo de quien tiene
 * el paquete (solo `codigo_ajeno`); `motivo` es por qué no se trajo el paquete (solo `codigo_no_traido`).
 */
export const QUE_HACER: Record<MotivoFuera, (x: { dueña: string; motivo: string }) => string> = {
  sin_clase: () => 'Ofrecerle otra clase; la clase quedó en su saldo',
  llena: () => 'Ofrecerle otra clase; la clase quedó en su saldo',
  sin_pago: () => 'Venderle su clase en el estudio y reservarle desde el panel',
  codigo_ajeno: ({ dueña }) => `Usaba el paquete de ${dueña}: venderle o reservarle con su propio paquete; la clase volvió al paquete de la dueña`,
  regla_del_paquete: () => 'Su paquete no le alcanza ese día; revisar con ella',
  ya_tiene_lugar: () => 'Ya tenía esa clase en LÜMA: nada que hacer',
  ya_paso: () => 'La clase ya pasó: verificar si vino',
  codigo_no_traido: ({ motivo }) => `Su reserva usaba un paquete que no se trajo (${motivo}): revisar con ella`,
  cuenta_no_traida: () => 'Su cuenta no se trajo: atenderla a mano',
};

const NOMBRE_DEL_PENDIENTE: Record<Pendiente['tipo'], string> = {
  sin_correo: 'Sin correo',
  par: 'Posible misma persona',
  cuenta_desactivada: 'Cuenta desactivada en LÜMA',
  producto_sin_mapa: 'Producto sin equivalente en LÜMA',
  codigo: 'Paquete usado por otra persona',
  correo_en_mayusculas: 'Correo con mayúsculas en LÜMA',
  ya_importado: 'Ya se trajo antes',
};

const POR_QUE_PAR: Record<Par['por'][number], string> = { telefono: 'mismo celular', nombre: 'mismo nombre', gmail: 'mismo Gmail' };

export const ARCHIVOS_DEL_INFORME = [
  'resumen.md', 'alumnas.csv', 'paquetes.csv', 'reservas-entran.csv', 'reservas-no-entran.csv', 'reservas-otras.csv',
  'paquetes-fuera.csv', 'pendientes.csv', 'plan.json',
] as const;

const SEP = ' · ';
const porTexto = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;
/** «Lun 4 ene 2027»: el día con el año, porque el informe cruza de diciembre a enero. */
const dia = (iso: string) => `${dayLabelShort(iso)} ${iso.slice(0, 4)}`;
/** «31 ene 2027». */
const fecha = (iso: string) => `${dayMonth(iso)} ${iso.slice(0, 4)}`;
/** `cercanas` llega como «las 8:00 AM» (`laHora`); en la tabla va solo la hora. */
const soloHora = (texto: string) => texto.replace(/^las? /, '');
const clavePar = (p: Par) => `${p.a}|${p.b}`;
const claveConY = (clave: string) => clave.split('|').join(' y ');

/** El motivo corto de un paquete que no se trajo, del aviso que deja `armarPlan` en la reserva. */
function motivoDelPaquete(avisos: string[]): { motivo: string; resto: string[] } {
  const [primero = '', ...resto] = avisos;
  const noSeTrajo = /^El paquete (\S+) no se trajo: (.+)$/.exec(primero);
  if (noSeTrajo) return { motivo: `${noSeTrajo[1]}: ${noSeTrajo[2]}`, resto };
  const noEsta = /^El paquete (\S+) no está en la hoja de saldos$/.exec(primero);
  if (noEsta) return { motivo: `${noEsta[1]}: no está en la hoja de saldos`, resto };
  return { motivo: primero, resto };
}

/** Lo que recepción hace con una reserva que no entra; sus otros avisos van detrás, separados por « · ». */
export function queHacer(r: ReservaPlan, plan: Plan): string {
  if (r.motivo === null) return '';
  let avisos = r.avisos;
  let motivo = '';
  if (r.motivo === 'codigo_no_traido') ({ motivo, resto: avisos } = motivoDelPaquete(r.avisos));
  const dueña = plan.paquetes.find((p) => p.codigo === r.codigo)?.correo ?? '';
  return [QUE_HACER[r.motivo]({ dueña, motivo }), ...avisos].join(SEP);
}

type Persona = { nombre: string; telefono: string };

/** Nombre y celular de quien sale en una fila: de su cuenta del plan o, si no se trae cuenta (R23), de Acuity. */
function personas(plan: Plan, datos: DatosAcuity) {
  const alumnas = new Map<string, AlumnaPlan>(plan.alumnas.map((a) => [a.correo, a]));
  const deAlumna = (correo: string): Persona | null => {
    const a = alumnas.get(correo);
    return a ? { nombre: `${a.nombre} ${a.apellido}`.trim(), telefono: a.telefono ?? '' } : null;
  };
  const reservas = new Map(datos.reservas.map((r) => [r.idAcuity, r]));
  const paquetes = new Map(datos.paquetes.map((p) => [p.codigo, p]));
  const deCita = (id: string): Persona => {
    const r = reservas.get(id);
    return { nombre: r ? `${r.nombre} ${r.apellido}`.trim() : '', telefono: r?.telefono.trim() ?? '' };
  };
  return {
    deReserva: (correo: string, id: string): Persona => deAlumna(correo) ?? deCita(id),
    dePaquete: (correo: string, codigo: string): Persona =>
      deAlumna(correo) ??
      (codigo.startsWith('suelta:') ? deCita(codigo.slice('suelta:'.length)) : { nombre: paquetes.get(codigo)?.nombreDeQuien.trim() ?? '', telefono: '' }),
  };
}

function resumen(plan: Plan): string {
  const c = plan.conteos;
  const yaPaso = c.ya_paso ?? 0;
  const ilimitados = plan.paquetes.filter((p) => p.clases === null).length;
  const pendientes = plan.pendientes.length;
  const l: string[] = [`# Seco de Acuity: corte del ${diaDeMes(plan.corte)}`, ''];
  if (yaPaso > 0) {
    l.push(
      `> **Ojo: ${plural(yaPaso, 'clase desde el corte ya pasó', 'clases desde el corte ya pasaron')}.** No vuelve${yaPaso === 1 ? '' : 'n'} a ningún saldo: recepción verifica si vino (ver reservas-no-entran.csv).`,
      '',
    );
  }
  l.push(
    '**No se escribió nada.** Este es el plan de lo que se haría.',
    '',
    `- Alumnas: ${plan.alumnas.length} (${plural(c.alumnas_nuevas, 'nueva', 'nuevas')}, ${c.alumnas_existentes} ${c.alumnas_existentes === 1 ? 'ya estaba' : 'ya estaban'} en LÜMA)`,
    `- Paquetes: ${c.paquetes}, con ${plural(c.clases_que_se_dan, 'clase', 'clases')} en total${ilimitados > 0 ? ` y ${plural(ilimitados, 'Ilimitado', 'Ilimitados')}` : ''}`,
    `- Reservas desde el corte: ${c.reservas_entran} ${c.reservas_entran === 1 ? 'entra' : 'entran'}, ${c.reservas_no_entran} no ${c.reservas_no_entran === 1 ? 'entra' : 'entran'}`,
    pendientes > 0
      ? `- **Pendientes: ${pendientes}.** La corrida real no arranca hasta resolverlos (ver pendientes.csv).`
      : '- Pendientes: ninguno.',
    '',
    `Código del plan: \`${plan.hash}\``,
    '',
  );
  if (plan.exportHora !== null) {
    const t = new Date(plan.exportHora);
    l.push(`Export de Acuity: ${diaDeMes(studioDate(t))} a ${laHora(studioTime(t))}.`);
  } else {
    l.push('Export de Acuity: sin hora (no traía reservas ni paquetes).');
  }

  const porMotivo = ACUITY_MOTIVOS.filter((m) => (c[m] ?? 0) > 0);
  if (porMotivo.length > 0) {
    l.push('', '## Las reservas que no entran', '');
    for (const m of porMotivo) l.push(`- ${NOMBRE_DEL_MOTIVO[m]}: ${c[m]}`);
    l.push('', 'Qué hacer con cada una: reservas-no-entran.csv.');
  }

  if (pendientes > 0) {
    l.push('', '## Pendientes', '');
    for (const p of plan.pendientes) l.push(`- ${NOMBRE_DEL_PENDIENTE[p.tipo]} (${claveConY(p.clave)}): ${p.detalle}`);
  }

  const avisos = [
    ...plan.alumnas.flatMap((a) => a.avisos.map((x) => `- ${a.correo}: ${x}`)),
    ...plan.paquetes.flatMap((p) => p.avisos.map((x) => `- Paquete ${p.codigo} de ${p.correo}: ${x}`)),
  ];
  if (avisos.length > 0) l.push('', '## Avisos', '', ...avisos, '', 'Los avisos de cada reserva van en su archivo.');

  const conPendiente = new Set(plan.pendientes.filter((p) => p.tipo === 'par').map((p) => p.clave));
  const decididos = plan.pares.filter((p) => !conPendiente.has(clavePar(p)));
  if (decididos.length > 0) {
    l.push('', '## Posibles misma persona, ya decididas en decisiones.csv', '');
    for (const p of decididos) l.push(`- ${p.a} y ${p.b} (${p.por.map((x) => POR_QUE_PAR[x]).join(', ')})`);
  }

  const queNo = [
    plan.fuera.length > 0 ? `- Paquetes que no se traen: ${plan.fuera.length} (ver paquetes-fuera.csv).` : '',
    plan.otras.length > 0 ? `- Citas que no son clases de grupo: ${plan.otras.length} (ver reservas-otras.csv): se atienden a mano.` : '',
  ].filter(Boolean);
  if (queNo.length > 0) l.push('', '## Lo que no se trae', '', ...queNo);

  if (plan.noTraidas.length > 0) {
    l.push('', '## Cuentas con no_traer en decisiones.csv', '');
    for (const n of plan.noTraidas) l.push(`- ${n.correo}: no se trae nada suyo; sus reservas salen en reservas-no-entran.csv`);
  }

  if (plan.clasesQueFaltan) {
    const { desde, hasta } = plan.clasesQueFaltan;
    l.push('', '## Clases que el sistema aún no crea', '', `- Del ${diaDeMes(desde)} al ${diaDeMes(hasta)}: la corrida real las crea antes de traer las reservas.`);
  }

  l.push(
    '',
    '## Los archivos',
    '',
    '- alumnas.csv: cada alumna que se trae. A las que ya estaban en LÜMA no se les cambia el nombre ni el celular.',
    '- paquetes.csv: cada paquete, cuántas clases le quedaban en Acuity y cuántas se le dan en LÜMA.',
    '- reservas-entran.csv: las reservas que quedan hechas en LÜMA.',
    '- reservas-no-entran.csv: las que no, con qué hacer con cada una y dos clases cercanas con lugar.',
    '- reservas-otras.csv: las citas que no son clases de grupo (privadas y demás).',
    '- paquetes-fuera.csv: los paquetes que no se traen y por qué.',
    '- pendientes.csv: lo que hay que decidir antes de la corrida real.',
    '- plan.json: el plan completo, para la corrida real.',
    '',
  );
  return l.join('\n');
}

function archivosCsv(plan: Plan, datos: DatosAcuity): Record<string, string> {
  const quien = personas(plan, datos);
  const porDia = (a: ReservaPlan, b: ReservaPlan) =>
    porTexto(a.correo, b.correo) || porTexto(a.fecha, b.fecha) || porTexto(a.horaLuma, b.horaLuma) || porTexto(a.idAcuity, b.idAcuity);
  const entran = plan.reservas.filter((r) => r.entra).sort(porDia);
  const noEntran = plan.reservas.filter((r) => !r.entra).sort(porDia);

  const alumnas = escribirCsv(
    ['correo', 'nombre', 'apellido', 'telefono', 'cuenta', 'paquetes', 'reservas_entran', 'reservas_no_entran', 'avisos'],
    plan.alumnas.map((a) => ({
      correo: a.correo, nombre: a.nombre, apellido: a.apellido, telefono: a.telefono ?? '',
      cuenta: a.existente ? 'Ya estaba en LÜMA' : 'Nueva',
      paquetes: plan.paquetes.filter((p) => p.correo === a.correo).map((p) => p.codigo).sort(porTexto).join(', '),
      reservas_entran: String(entran.filter((r) => r.correo === a.correo).length),
      reservas_no_entran: String(noEntran.filter((r) => r.correo === a.correo).length),
      avisos: a.avisos.join(SEP),
    })),
  );

  const paquetes = escribirCsv(
    [
      'correo', 'nombre', 'codigo', 'producto_en_acuity', 'paquete_en_luma', 'le_quedaban', 'reservas_desde_el_corte',
      'ya_pasaron', 'clases_que_se_le_dan', 'empieza', 'vence', 'vence_en_acuity', 'avisos',
    ],
    [...plan.paquetes]
      .sort((a, b) => porTexto(a.correo, b.correo) || porTexto(a.codigo, b.codigo))
      .map((p) => ({
        correo: p.correo, nombre: quien.dePaquete(p.correo, p.codigo).nombre, codigo: p.codigo, producto_en_acuity: p.producto,
        paquete_en_luma: p.nombre, le_quedaban: p.restantes === null ? 'Ilimitado' : String(p.restantes),
        reservas_desde_el_corte: String(p.reservasDesdeCorte), ya_pasaron: String(p.yaPaso),
        clases_que_se_le_dan: p.clases === null ? 'Ilimitado' : String(p.clases),
        empieza: fecha(p.startsOn), vence: fecha(p.expiresOn), vence_en_acuity: p.venceAcuity ? fecha(p.venceAcuity) : 'Sin fecha',
        avisos: p.avisos.join(SEP),
      })),
  );

  const reservasEntran = escribirCsv(
    ['correo', 'nombre', 'telefono', 'dia', 'hora_acuity', 'hora_luma', 'paquete', 'avisos'],
    entran.map((r) => {
      const q = quien.deReserva(r.correo, r.idAcuity);
      return {
        correo: r.correo, nombre: q.nombre, telefono: q.telefono, dia: dia(r.fecha), hora_acuity: timeLabel(r.hora),
        hora_luma: timeLabel(r.horaLuma), paquete: r.codigo ?? '', avisos: r.avisos.join(SEP),
      };
    }),
  );

  const reservasNoEntran = escribirCsv(
    ['correo', 'nombre', 'telefono', 'dia', 'hora_acuity', 'motivo', 'que_hacer', 'cercana_1', 'cercana_2'],
    noEntran.map((r) => {
      const q = quien.deReserva(r.correo, r.idAcuity);
      return {
        correo: r.correo, nombre: q.nombre, telefono: q.telefono, dia: dia(r.fecha), hora_acuity: timeLabel(r.hora),
        motivo: r.motivo ? NOMBRE_DEL_MOTIVO[r.motivo] : '', que_hacer: queHacer(r, plan),
        cercana_1: soloHora(r.cercanas[0] ?? ''), cercana_2: soloHora(r.cercanas[1] ?? ''),
      };
    }),
  );

  const reservasOtras = escribirCsv(
    ['correo', 'nombre', 'telefono', 'dia', 'hora', 'tipo_de_cita', 'coach', 'codigo', 'pagada', 'que_hacer'],
    plan.otras.map((r) => ({
      correo: limpiarCorreo(r.correo), nombre: `${r.nombre} ${r.apellido}`.trim(), telefono: r.telefono.trim(), dia: dia(r.fecha),
      hora: timeLabel(r.hora), tipo_de_cita: r.tipo, coach: r.coach, codigo: r.codigo,
      pagada: r.pagada || r.pagadoEnLineaCents > 0 ? 'Sí' : 'No', que_hacer: 'No es clase de grupo: no se trae, atenderla a mano',
    })),
  );

  const paquetesFuera = escribirCsv(
    ['correo', 'nombre', 'codigo', 'producto_en_acuity', 'le_quedaban', 'por_que_no_se_trae'],
    plan.fuera.map((p) => ({
      correo: p.correo, nombre: quien.dePaquete(p.correo, p.codigo).nombre, codigo: p.codigo, producto_en_acuity: p.producto,
      le_quedaban: p.restantes === 'ilimitado' ? 'Ilimitado' : p.restantes, por_que_no_se_trae: p.motivo,
    })),
  );

  const pendientes = escribirCsv(
    ['tipo', 'quien_o_que', 'que_hacer'],
    plan.pendientes.map((p) => ({ tipo: NOMBRE_DEL_PENDIENTE[p.tipo], quien_o_que: claveConY(p.clave), que_hacer: p.detalle })),
  );

  return {
    'alumnas.csv': alumnas,
    'paquetes.csv': paquetes,
    'reservas-entran.csv': reservasEntran,
    'reservas-no-entran.csv': reservasNoEntran,
    'reservas-otras.csv': reservasOtras,
    'paquetes-fuera.csv': paquetesFuera,
    'pendientes.csv': pendientes,
  };
}

/** `informe-20261229-2230`, con la hora de Cancún. */
const nombreDeCarpeta = (ahora: Date) => `informe-${studioDate(ahora).replaceAll('-', '')}-${studioTime(ahora).replace(':', '')}`;

/** Crea la carpeta del informe sin pisar otra del mismo minuto: `-2`, `-3`… */
async function carpetaNueva(carpeta: string, nombre: string): Promise<string> {
  await mkdir(carpeta, { recursive: true });
  for (let n = 1; ; n++) {
    const ruta = path.join(carpeta, n === 1 ? nombre : `${nombre}-${n}`);
    try {
      await mkdir(ruta);
      return ruta;
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== 'EEXIST') throw e;
    }
  }
}

/**
 * Escribe el informe del seco en `<carpeta>/informe-<AAAAMMDD-HHmm>/` y devuelve esa ruta. `datos` son los del export
 * (los mismos del plan): nombran a quien no trae cuenta (R23). Lanza el `ErrorAcuity` de `assertFueraDelRepo` si la
 * carpeta está dentro del repo, antes de escribir nada.
 */
export async function escribirInforme(
  carpeta: string,
  plan: Plan,
  opciones: { datos: DatosAcuity; ahora?: Date },
): Promise<string> {
  const fuera = assertFueraDelRepo(carpeta);
  const archivos: Record<string, string> = {
    'resumen.md': resumen(plan),
    ...archivosCsv(plan, opciones.datos),
    'plan.json': `${JSON.stringify(plan, null, 2)}\n`,
  };
  const dir = await carpetaNueva(fuera, nombreDeCarpeta(opciones.ahora ?? new Date()));
  for (const nombre of ARCHIVOS_DEL_INFORME) await writeFile(path.join(dir, nombre), archivos[nombre], 'utf8');
  return dir;
}

/**
 * Lee `plan.json` de un informe (la carpeta o el archivo) para `acuity:aplicar`. Lanza `ErrorAcuity` si no está, si no
 * se puede leer o si su `hash` no es el de su contenido (alguien lo cambió a mano después del seco).
 */
export async function leerPlan(ruta: string): Promise<Plan> {
  const resuelta = assertFueraDelRepo(ruta);
  const archivo = path.basename(resuelta) === 'plan.json' ? resuelta : path.join(resuelta, 'plan.json');
  let plan: Plan;
  try {
    plan = JSON.parse(await readFile(archivo, 'utf8')) as Plan;
  } catch {
    throw new ErrorAcuity([`No se pudo leer ${archivo}: vuelve a correr el seco.`]);
  }
  const { hash, ...resto } = plan;
  if (typeof hash !== 'string' || hashDelPlan(resto) !== hash) {
    throw new ErrorAcuity([`${archivo} no es el que escribió el seco (su código no cuadra con su contenido): vuelve a correr el seco.`]);
  }
  return plan;
}
