import { createHash } from 'node:crypto';
import { ACUITY_MOTIVOS, type AcuityMotivo } from '@/db/schema/acuity';
import { pickPackage, type PackageView } from '@/lib/booking/decide';
import { addDays, laHora, studioInstant, weekdayOf } from '@/lib/booking/time';
import { diaDeMes } from '@/lib/fechas-es';
import {
  aplicarCorreosDecididos, juntarCuentas, limpiarCorreo, nombreCanonico,
  type AlumnaPlan, type CuentaNoTraida, type Par,
} from './cuentas';
import { ErrorAcuity } from './errores';
import type { DatosAcuity, Pendiente, ReservaAcuity } from './formato';
import type { ClaseFoto, FotoBase } from './foto';
import { esIlimitadoVencido, nombreDeClases, planearPaquetes, type PaqueteFuera, type PaquetePlan } from './paquetes';

/**
 * El plan de la importación (spec §7.4, §10.1 y la §16): qué alumnas se traen, con qué paquetes y cuántas clases, y qué
 * reservas de Acuity entran a LÜMA y cuáles no, con su motivo. Función pura: los archivos y la foto de la base entran,
 * el plan sale. La usan el seco y la corrida real (que la vuelve a armar con la foto leída dentro de su transacción y
 * compara el `hash`). Cuidado central: ninguna alumna pierde ni gana una clase. Cada clase de `R + N − yaPaso` acaba en
 * una reserva que entra o en su saldo.
 */

/** Los nueve motivos de una reserva que no entra (R5). */
export type MotivoFuera = AcuityMotivo;

export type ReservaPlan = {
  idAcuity: string;
  correo: string; // el que queda (tras juntar cuentas); en sin_pago, el de Acuity
  /**
   * El paquete del plan al que pertenece la reserva (su código, o `suelta:<id>`), entre o no: así su clase se cuenta en
   * ese saldo. null si no hay paquete del plan: `sin_pago`, `codigo_no_traido`, la muestra que no se trajo y
   * `cuenta_no_traida` con su propio paquete.
   */
  codigo: string | null;
  claseKey: string; fecha: string; hora: string; horaLuma: string;
  entra: boolean; motivo: MotivoFuera | null; cercanas: string[]; avisos: string[];
};

export type Plan = {
  corte: string; exportHora: string | null;
  alumnas: AlumnaPlan[]; paquetes: PaquetePlan[]; reservas: ReservaPlan[];
  /** Las citas desde el corte, sin cancelar, que no son de un tipo de grupo (R7): van a `reservas-otras.csv`. */
  otras: ReservaAcuity[];
  fuera: PaqueteFuera[]; pares: Par[]; pendientes: Pendiente[];
  /** Las cuentas con `no_traer` que aparecen en el export (R12). */
  noTraidas: CuentaNoTraida[];
  clasesQueFaltan: { desde: string; hasta: string } | null;
  conteos: Record<string, number>;
  hash: string;
};

/**
 * R21: con `true`, `pickPackage` con todos sus paquetes debía elegir el del código. Con `false` (decisión del usuario del
 * 2026-12-20), la reserva sale del paquete que usó en Acuity: solo se pide que ese le alcance ese día (`pickPackage` con
 * `among` = {el del código}), y el tope del Ilimitado sigue contando todos sus paquetes, los de LÜMA y los del plan.
 */
export const EXIGIR_QUE_SE_ELIJA_EL_DEL_CODIGO: boolean = false;

export const MUESTRA_TOMADA = 'ya tomó su clase muestra';

const porTexto = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
/** El id del paquete del plan en la vista de `pickPackage`: no choca con los uuid de LÜMA. */
const idDelPlan = (codigo: string) => `acuity:${codigo}`;
const claveDeClase = (fecha: string, hora: string) => studioInstant(fecha, hora).toISOString();
const minutos = (hora: string) => Number(hora.slice(0, 2)) * 60 + Number(hora.slice(3, 5));
/** Los dígitos tal cual, como compara la app (`muestraConMismoCelular`): `9981115530` y `529981115530` son distintos. */
const celular = (t: string | null | undefined) => (t ?? '').replace(/\D/g, '');

/**
 * Los correos que el plan va a buscar en la base: todos los del export ya limpios y con las decisiones de correo, los
 * que se quedan en un par y los de las decisiones de código. Sin repetir y en orden. Es lo que se le pasa a
 * `fotoDeLaBase`.
 */
export function correosDeLosDatos(datos: DatosAcuity): string[] {
  const d = aplicarCorreosDecididos(datos);
  const correos = new Set<string>();
  for (const c of d.clientas) correos.add(c.correo);
  for (const p of d.paquetes) correos.add(p.correo);
  for (const r of d.reservas) correos.add(r.correo);
  for (const x of d.decisiones) {
    if (x.caso === 'par' && x.queda !== null) correos.add(limpiarCorreo(x.queda));
    if (x.caso === 'codigo' && x.correo !== null) correos.add(limpiarCorreo(x.correo));
  }
  correos.delete('');
  return [...correos].sort(porTexto);
}

/** Los celulares del export, tal como vienen: `fotoDeLaBase` revisa si alguno es de una alumna borrada que ya tomó la muestra. */
export const celularesDeLosDatos = (datos: DatosAcuity): string[] => [...new Set([...datos.clientas, ...datos.reservas].map((x) => x.telefono.trim()).filter(Boolean))].sort(porTexto);

/** R7 y R24: lo que impide armar el plan, todo junto. */
function revisarAntes(datos: DatosAcuity, foto: FotoBase): void {
  const errores: string[] = [];
  if (!datos.decisiones.some((d) => d.caso === 'tipo_grupo')) {
    errores.push('decisiones.csv no dice qué tipos de cita son clases de grupo (caso=tipo_grupo): sin eso no se arma el plan');
  }
  const codigos = new Set([...datos.paquetes.map((p) => p.codigo), ...datos.reservas.map((r) => r.codigo)]);
  for (const codigo of [...codigos].filter((c) => c !== '').sort(porTexto)) {
    const dia = foto.codigosImportados.get(codigo);
    if (dia !== undefined) errores.push(`El código ${codigo} ya se trajo en la corrida del ${diaDeMes(dia)}`);
  }
  for (const id of [...new Set(datos.reservas.map((r) => r.idAcuity))].sort(porTexto)) {
    const dia = foto.idsImportados.get(id);
    if (dia !== undefined) errores.push(`La cita ${id} ya se trajo en la corrida del ${diaDeMes(dia)}`);
  }
  if (errores.length > 0) throw new ErrorAcuity(errores);
}

/**
 * `descuentaAlReservar` ([ABIERTO-4]): la fórmula de las clases de cada paquete (`planearPaquetes`). La pasa quien llama
 * (el seco y la corrida real, con la misma), sin leer la constante aquí.
 */
export function armarPlan(
  datos: DatosAcuity,
  foto: FotoBase,
  opciones: { corte: string; exportHora: string | null; descuentaAlReservar: boolean },
): Plan {
  const { corte, exportHora, descuentaAlReservar } = opciones;
  revisarAntes(datos, foto);

  // Cuentas y paquetes (T4 y T5): una vuelta sin alias para saber quién trae algo, y la de verdad.
  const d = aplicarCorreosDecididos(datos);
  const previo = planearPaquetes(d, new Map(), foto.tipos, corte, { descuentaAlReservar });
  const cuentas = juntarCuentas(d, previo.conAlgo, foto.existentes, foto.parecidas);
  const p = planearPaquetes(d, cuentas.alias, foto.tipos, corte, { descuentaAlReservar });
  const ali = (c: string) => (c === '' ? '' : cuentas.alias.get(c) ?? c);
  const noTraidas = new Map(cuentas.noTraidas.map((n) => [n.correo, n]));

  // La muestra (decisión 4, R13): ya tomada en LÜMA (por correo o celular) o repetida dentro del export. El celular que se
  // compara es el que `darPaqueteTx` revisará al aplicar (`muestraConMismoCelular`): el guardado en LÜMA si ya tiene cuenta
  // (la corrida no se lo cambia; sin celular no se compara), o el de Acuity, que es el que se le escribe a una nueva. Su
  // propia cuenta no hace falta apartarla: si ya tomó la muestra con ella, su correo ya está en `muestras.correos`.
  const celularEnLuma = new Map(foto.parecidas.map((c) => [c.id, c.phone]));
  const celularQueRevisa = (a: AlumnaPlan | undefined) =>
    celular(a?.existente && celularEnLuma.has(a.existente.id) ? celularEnLuma.get(a.existente.id) : a?.telefono);
  const fuera: PaqueteFuera[] = [...p.fuera];
  const muestraFuera = new Set<string>();
  const conMuestra = new Set(foto.muestras.correos);
  const celularesConMuestra = new Set([...foto.muestras.celulares].filter(Boolean));
  const muestras = p.paquetes
    .filter((x) => x.tipo.isTrial)
    .sort((a, b) => porTexto(a.startsOn, b.startsOn) || porTexto(a.codigo, b.codigo));
  for (const m of muestras) {
    const tel = celularQueRevisa(cuentas.alumnas.get(m.correo));
    if (conMuestra.has(m.correo) || (tel !== '' && celularesConMuestra.has(tel))) {
      muestraFuera.add(m.codigo);
      fuera.push({ codigo: m.codigo, correo: m.correo, producto: m.producto, restantes: m.restantes === null ? 'ilimitado' : String(m.restantes), motivo: MUESTRA_TOMADA });
      continue;
    }
    conMuestra.add(m.correo);
    if (tel !== '') celularesConMuestra.add(tel);
  }
  const paquetes: PaquetePlan[] = p.paquetes
    .filter((x) => !muestraFuera.has(x.codigo))
    .map((x) => ({ ...x, avisos: [...x.avisos] }));
  const paquetePorCodigo = new Map(paquetes.map((x) => [x.codigo, x]));
  const fueraPorCodigo = new Map(fuera.map((x) => [x.codigo, x]));
  const enLaHoja = new Set(d.paquetes.map((x) => x.codigo));

  // Las citas desde el corte, sin cancelar: las de grupo al plan, las demás a `otras` (R7).
  const grupo = new Set(d.decisiones.flatMap((x) => (x.caso === 'tipo_grupo' ? [x.tipo] : [])));
  const desdeC = d.reservas.filter((r) => !r.cancelada && r.fecha >= corte);
  const otras = desdeC
    .filter((r) => !grupo.has(r.tipo))
    .sort((a, b) => porTexto(a.fecha, b.fecha) || porTexto(a.hora, b.hora) || porTexto(a.idAcuity, b.idAcuity));
  const deGrupo = desdeC
    .filter((r) => grupo.has(r.tipo))
    .sort((a, b) => Date.parse(a.reservadaEl) - Date.parse(b.reservadaEl) || porTexto(a.idAcuity, b.idAcuity));

  const mapaHoras = new Map(d.decisiones.flatMap((x) => (x.caso === 'hora' ? [[`${x.weekday} ${x.de}`, x.a] as const] : [])));
  const ahora = Date.parse(foto.ahora);

  // Primera vuelta: los motivos que no dependen del cupo ni del orden. Su orden:
  // (de otra con un código vencido) → cuenta_no_traida → sin_pago → (muestra no traída: regla_del_paquete) →
  // codigo_no_traido → ya_paso → codigo_ajeno.
  type Fila = ReservaPlan & { r: ReservaAcuity; paquete: PaquetePlan | null };
  const filas: Fila[] = deGrupo.map((r) => {
    const quien = ali(r.correo);
    const pagada = r.pagada || r.pagadoEnLineaCents > 0;
    const codigoAcuity = r.codigo !== '' ? r.codigo : pagada ? `suelta:${r.idAcuity}` : null;
    const paquete = codigoAcuity === null ? null : paquetePorCodigo.get(codigoAcuity) ?? null;
    const horaLuma = mapaHoras.get(`${weekdayOf(r.fecha)} ${r.hora}`) ?? r.hora;
    const avisos: string[] = [];
    if (horaLuma !== r.hora) avisos.push(`Se pasó de ${laHora(r.hora)} a ${laHora(horaLuma)} por el mapa de horas`);
    const yaEmpezo = studioInstant(r.fecha, r.hora).getTime() <= ahora;

    let motivo: MotivoFuera | null = null;
    const noTraida = noTraidas.get(quien);
    // Decisión A (2026-12-20): la reserva de otra con un código vencido antes del corte no cuenta en el paquete de su dueña
    // (ni en su N ni en su saldo): va a la lista de recepción sin darle la clase a nadie, con el motivo que le toque.
    const ajenaDeVencido = paquete !== null && paquete.venceAcuity !== null && paquete.venceAcuity < corte && paquete.correo !== quien;
    if (ajenaDeVencido) {
      motivo = noTraida ? 'cuenta_no_traida' : yaEmpezo ? 'ya_paso' : 'codigo_ajeno';
      avisos.push(`Usaba el paquete ${paquete.codigo} de ${paquete.correo}, que venció el ${diaDeMes(paquete.venceAcuity!)} en Acuity: la clase no se le da a nadie`);
    } else if (noTraida && paquete && yaEmpezo && noTraida.existente !== null) {
      // R3 también aquí: usó el paquete de otra en una clase que ya pasó; se resta de ese paquete y T9 la anota con su
      // cuenta (`noTraidas[].existente`), que el CHECK pide para `ya_paso`.
      motivo = 'ya_paso';
      avisos.push(`Su cuenta no se trae; la clase ya pasó y usaba el paquete ${paquete.codigo} de ${paquete.correo}: se resta de ese paquete`);
    } else if (noTraida) {
      motivo = 'cuenta_no_traida';
      if (paquete && yaEmpezo) {
        avisos.push(`La clase ya pasó y usaba el paquete ${paquete.codigo} de ${paquete.correo}: esa clase vuelve a su saldo, revisar si la tomó`);
      }
    } else if (r.codigo === '' && !pagada) {
      motivo = 'sin_pago';
    } else if (muestraFuera.has(r.codigo)) {
      motivo = 'regla_del_paquete';
      avisos.push(`Su paquete ${r.codigo} no se trajo: ${MUESTRA_TOMADA}`);
    } else if (!paquete) {
      motivo = 'codigo_no_traido';
      if (r.codigo === '') avisos.push('Pagó su clase sin código, pero no tiene correo en Acuity: primero decidir su correo');
      else if (fueraPorCodigo.has(r.codigo)) avisos.push(`El paquete ${r.codigo} no se trajo: ${fueraPorCodigo.get(r.codigo)!.motivo}`);
      else if (enLaHoja.has(r.codigo)) avisos.push(`El paquete ${r.codigo} no se trajo: falta decidir algo de él (ver pendientes)`);
      else avisos.push(`El paquete ${r.codigo} no está en la hoja de saldos`);
    } else if (yaEmpezo) {
      motivo = 'ya_paso'; // R3: la tomó (o la perdió) en el estudio, quien sea que la reservó: no vuelve a ningún saldo
    } else if (paquete.correo !== quien) {
      motivo = 'codigo_ajeno';
    }
    const suPaquete = ajenaDeVencido ? null : paquete;
    return {
      r, paquete: suPaquete, idAcuity: r.idAcuity, correo: quien, codigo: suPaquete?.codigo ?? null,
      claseKey: claveDeClase(r.fecha, horaLuma), fecha: r.fecha, hora: r.hora, horaLuma,
      entra: false, motivo, cercanas: [], avisos,
    };
  });

  // R3: las que ya pasaron se restan de las clases de su paquete (la de otra con un código vencido no tiene).
  for (const f of filas) if (f.motivo === 'ya_paso' && f.paquete) f.paquete.yaPaso += 1;
  // El vencido antes del corte se trae solo para sus N reservas: si todas ya pasaron, sería un paquete vacío y ya vencido.
  // No se trae; sus reservas quedan `ya_paso` sin paquete del plan.
  const vencidoSinNada = new Set(
    paquetes
      .filter((x) => x.venceAcuity !== null && x.venceAcuity < corte && x.reservasDesdeCorte > 0 && x.yaPaso === x.reservasDesdeCorte)
      .map((x) => x.codigo),
  );
  for (const codigo of vencidoSinNada) {
    const x = paquetePorCodigo.get(codigo)!;
    const deAcuity = d.paquetes.find((y) => y.codigo === codigo)!;
    fuera.push({
      codigo, correo: x.correo, producto: x.producto,
      restantes: deAcuity.restantes === 'ilimitado' ? 'ilimitado' : String(deAcuity.restantes),
      motivo: `Venció el ${diaDeMes(x.venceAcuity!)} en Acuity y sus reservas desde el corte ya pasaron`,
    });
    paquetes.splice(paquetes.indexOf(x), 1);
  }
  for (const f of filas) {
    if (f.paquete && vencidoSinNada.has(f.paquete.codigo)) [f.paquete, f.codigo] = [null, null];
  }
  for (const x of paquetes) {
    if (x.yaPaso === 0 || x.clases === null) continue;
    const quedan = x.clases - x.yaPaso;
    if (quedan < 0) x.avisos.push(`Tiene ${x.yaPaso} clases que ya pasaron y solo ${x.clases} por dar: se le dan 0, revisar`);
    x.clases = Math.max(quedan, 0);
    // El Ilimitado vencido se llama por sus clases: con las que ya pasaron fuera, para que nombre y clases digan lo mismo.
    if (esIlimitadoVencido(x)) x.nombre = nombreDeClases(x.clases);
  }

  // Segunda vuelta, en el orden de `reservada_el`: la clase, su lugar, el cupo y el paquete.
  // sin_clase → ya_tiene_lugar → llena → regla_del_paquete.
  const cupo = new Map([...foto.clases].map(([k, cl]) => [k, cl.libres]));
  const apartadasUsadas = new Set<string>();
  const entradas = new Map<string, Set<string>>(); // correo → clases donde ya entró en este plan
  const usadosPlan = new Map<string, Map<string, Record<string, number>>>(); // correo → fecha → id → clases
  const entraronDe = new Map<string, number>(); // código → reservas que entraron
  const tieneLugar = (correo: string, key: string) => foto.ocupadas.get(correo)?.has(key) === true || entradas.get(correo)?.has(key) === true;

  for (const f of filas) {
    if (f.motivo !== null) continue;
    const paquete = f.paquete!;
    const clase = foto.clases.get(f.claseKey);
    if (!clase || !clase.programada) {
      f.motivo = 'sin_clase';
      continue;
    }
    if (Date.parse(clase.startsAt) <= ahora) {
      f.motivo = 'sin_clase';
      f.avisos.push('La clase de LÜMA a esa hora ya empezó');
      continue;
    }
    if (tieneLugar(f.correo, f.claseKey)) {
      f.motivo = 'ya_tiene_lugar';
      continue;
    }
    const studentId = cuentas.alumnas.get(f.correo)?.existente?.id;
    const apartada = studentId !== undefined && foto.apartadas.get(f.claseKey)?.has(studentId) === true && !apartadasUsadas.has(`${f.claseKey} ${studentId}`);
    if (!apartada && (cupo.get(f.claseKey) ?? 0) <= 0) {
      f.motivo = 'llena';
      continue;
    }

    // El paquete (R21): todos sus paquetes, los de LÜMA y los del plan, con todo lo que ya usa ese día.
    const vistas: PackageView[] = [
      ...(foto.paquetesLuma.get(f.correo) ?? []),
      ...paquetes.filter((x) => x.correo === f.correo).map((x): PackageView => ({
        id: idDelPlan(x.codigo), classes: x.clases, startsOn: x.startsOn, expiresOn: x.expiresOn,
        balance: x.clases === null ? 0 : x.clases - (entraronDe.get(x.codigo) ?? 0),
        pauses: [], followsId: null, validityDays: x.validityDays,
      })),
    ];
    const usados: Record<string, number> = { ...(foto.usadasDia.get(f.correo)?.get(f.fecha) ?? {}) };
    for (const [id, n] of Object.entries(usadosPlan.get(f.correo)?.get(f.fecha) ?? {})) usados[id] = (usados[id] ?? 0) + n;
    const propio = idDelPlan(paquete.codigo);
    const elegido = EXIGIR_QUE_SE_ELIJA_EL_DEL_CODIGO
      ? pickPackage(vistas, f.fecha, usados, foto.reglas)
      : pickPackage(vistas, f.fecha, usados, foto.reglas, new Set([propio]));
    if (elegido?.id !== propio) {
      f.motivo = 'regla_del_paquete';
      continue;
    }

    f.entra = true;
    if (apartada) apartadasUsadas.add(`${f.claseKey} ${studentId}`);
    else cupo.set(f.claseKey, (cupo.get(f.claseKey) ?? 0) - 1);
    entradas.set(f.correo, new Set([...(entradas.get(f.correo) ?? []), f.claseKey]));
    const delDia = usadosPlan.get(f.correo) ?? new Map<string, Record<string, number>>();
    const usadoHoy = delDia.get(f.fecha) ?? {};
    usadoHoy[propio] = (usadoHoy[propio] ?? 0) + 1;
    delDia.set(f.fecha, usadoHoy);
    usadosPlan.set(f.correo, delDia);
    entraronDe.set(paquete.codigo, (entraronDe.get(paquete.codigo) ?? 0) + 1);
    if (clase.coach !== '' && f.r.coach !== '' && nombreCanonico(clase.coach, '') !== nombreCanonico(f.r.coach, '')) {
      f.avisos.push(`En Acuity era con ${f.r.coach}; en LÜMA es con ${clase.coach}`);
    }
  }

  // Las cercanas de las que no entran (no de las que ya pasaron): mismo día, en pie, con lugar al final del plan.
  const clasesDelDia = new Map<string, ClaseFoto[]>();
  for (const cl of foto.clases.values()) clasesDelDia.set(cl.fecha, [...(clasesDelDia.get(cl.fecha) ?? []), cl]);
  for (const f of filas) {
    if (f.entra || f.motivo === 'ya_paso') continue;
    f.cercanas = (clasesDelDia.get(f.fecha) ?? [])
      .filter((cl) => cl.programada && (cupo.get(cl.key) ?? 0) > 0 && cl.key !== f.claseKey && Date.parse(cl.startsAt) > ahora && !tieneLugar(f.correo, cl.key))
      .sort((a, b) => Math.abs(minutos(a.hora) - minutos(f.hora)) - Math.abs(minutos(b.hora) - minutos(f.hora)) || porTexto(a.hora, b.hora))
      .slice(0, 2)
      .map((cl) => laHora(cl.hora));
  }

  const reservas: ReservaPlan[] = filas
    .map((f): ReservaPlan => ({
      idAcuity: f.idAcuity, correo: f.correo, codigo: f.codigo, claseKey: f.claseKey, fecha: f.fecha, hora: f.hora,
      horaLuma: f.horaLuma, entra: f.entra, motivo: f.motivo, cercanas: f.cercanas, avisos: f.avisos,
    }))
    .sort((a, b) => porTexto(a.idAcuity, b.idAcuity));

  // Las clases que el reloj todavía no crea (§7.5): del día siguiente a `clases_hasta` a la última reserva.
  const ultima = deGrupo.reduce((max, r) => (r.fecha > max ? r.fecha : max), '');
  const desde = foto.clasesHasta === null ? corte : addDays(foto.clasesHasta, 1);
  const clasesQueFaltan = ultima !== '' && ultima >= desde ? { desde, hasta: ultima } : null;

  // Solo las cuentas que traen algo: un paquete del plan o una reserva que pide su cuenta (todas menos `sin_pago`, que
  // puede ir sin ella; las de `cuenta_no_traida` y las `ya_paso` de una cuenta no traída no están en `alumnas`). Una cuenta
  // se queda vacía cuando su muestra va a `fuera` sin reservas o cuando un pendiente de la primera pasada se resolvió.
  const conAlgo = new Set([...paquetes.map((x) => x.correo), ...reservas.filter((x) => x.motivo !== 'sin_pago').map((x) => x.correo)]);
  const alumnas = [...cuentas.alumnas.values()].filter((a) => conAlgo.has(a.correo)).sort((a, b) => porTexto(a.correo, b.correo));
  // Con la cuenta quitada se van sus pendientes de cuenta (`cuenta_desactivada`, `correo_en_mayusculas`: su clave es ese
  // correo y la corrida no la toca). Los `par` se quedan aunque los dos lados estén vacíos: juntarla mueve su alias y
  // puede cambiar lo que se trae (su muestra se revisaría con el correo y el celular de la otra).
  const quitadas = new Set([...cuentas.alumnas.keys()].filter((c) => !conAlgo.has(c)));
  const deCuentaQuitada = (x: Pendiente) => (x.tipo === 'cuenta_desactivada' || x.tipo === 'correo_en_mayusculas') && quitadas.has(x.clave);
  const pendientesVistos = new Map<string, Pendiente>();
  for (const x of [...cuentas.pendientes, ...p.pendientes]) if (!deCuentaQuitada(x)) pendientesVistos.set(`${x.tipo} ${x.clave}`, x);
  // La importada que ya espera (o tiene una oferta) en LÜMA en una clase del plan donde no entra una reserva suya: T9 solo
  // cierra su lugar en la fila donde le da la clase (R25). Las demás se cierran a mano antes de aplicar. Una clase es del
  // plan si alguna de sus reservas cae ahí y no ya pasó.
  const clasesDelPlan = new Set(reservas.filter((x) => x.motivo !== 'ya_paso').map((x) => x.claseKey));
  const enEspera: Pendiente[] = [];
  for (const a of alumnas) {
    for (const [k, estado] of foto.enEspera.get(a.correo) ?? []) {
      if (!clasesDelPlan.has(k) || entradas.get(a.correo)?.has(k)) continue;
      const cl = foto.clases.get(k)!;
      const donde = estado === 'ofrecida' ? 'tiene una oferta de la lista de espera en' : 'espera lugar en';
      enEspera.push({
        tipo: 'lista_de_espera', clave: `${a.correo} ${cl.fecha} ${cl.hora}`,
        detalle: `${a.correo} ${donde} la clase del ${diaDeMes(cl.fecha)} a ${laHora(cl.hora)} y la importación no le da esa clase: reservarle desde el panel si hay lugar, o que ella salga de la lista desde su app, y volver a correr el seco`,
      });
    }
  }
  for (const x of enEspera.sort((a, b) => porTexto(a.clave, b.clave))) pendientesVistos.set(`${x.tipo} ${x.clave}`, x);

  const conteos: Record<string, number> = {
    alumnas_nuevas: alumnas.filter((a) => a.existente === null).length,
    alumnas_existentes: alumnas.filter((a) => a.existente !== null).length,
    paquetes: paquetes.length,
    clases_que_se_dan: paquetes.reduce((n, x) => n + (x.clases ?? 0), 0),
    reservas_entran: reservas.filter((x) => x.entra).length,
    reservas_no_entran: reservas.filter((x) => !x.entra).length,
  };
  for (const m of ACUITY_MOTIVOS) conteos[m] = reservas.filter((x) => x.motivo === m).length;

  const sinHash: Omit<Plan, 'hash'> = {
    corte, exportHora, alumnas, paquetes, reservas, otras,
    fuera: fuera.sort((a, b) => porTexto(a.correo, b.correo) || porTexto(a.codigo, b.codigo)),
    pares: cuentas.pares,
    pendientes: [...pendientesVistos.values()],
    noTraidas: cuentas.noTraidas,
    clasesQueFaltan, conteos,
  };
  return { ...sinHash, hash: hashDelPlan(sinHash) };
}

/** JSON con las llaves de cada objeto en orden: el mismo dato da el mismo texto. */
function canonico(valor: unknown): string {
  return JSON.stringify(valor, (_k, v: unknown) =>
    v !== null && typeof v === 'object' && !Array.isArray(v)
      ? Object.fromEntries(Object.entries(v as Record<string, unknown>).sort(([a], [b]) => porTexto(a, b)))
      : v,
  );
}

/**
 * sha256 (hex) de lo que se escribe: el corte y la hora del export; de cada alumna su correo, su cuenta, nombre,
 * apellido y celular; de cada paquete su código, dueña, tipo, nombre, clases (ya sin las que pasaron), R, N, yaPaso,
 * fechas, vencimiento en Acuity y producto; de cada reserva su id, dueña, paquete, clase, si entra y su motivo. Las
 * listas van ordenadas; sin avisos ni cercanas. El reformer no entra: lo elige la corrida real.
 */
export function hashDelPlan(p: Omit<Plan, 'hash'>): string {
  const datos = {
    corte: p.corte,
    exportHora: p.exportHora,
    alumnas: [...p.alumnas].sort((a, b) => porTexto(a.correo, b.correo)).map((a) => ({
      correo: a.correo, existente: a.existente?.id ?? null, nombre: a.nombre, apellido: a.apellido, telefono: a.telefono,
    })),
    paquetes: [...p.paquetes].sort((a, b) => porTexto(a.codigo, b.codigo)).map((x) => ({
      codigo: x.codigo, correo: x.correo, tipo: x.tipo.key, nombre: x.nombre, clases: x.clases,
      restantes: x.restantes, reservasDesdeCorte: x.reservasDesdeCorte, yaPaso: x.yaPaso,
      startsOn: x.startsOn, expiresOn: x.expiresOn, validityDays: x.validityDays,
      venceAcuity: x.venceAcuity, producto: x.producto,
    })),
    reservas: [...p.reservas].sort((a, b) => porTexto(a.idAcuity, b.idAcuity)).map((r) => ({
      idAcuity: r.idAcuity, correo: r.correo, codigo: r.codigo, claseKey: r.claseKey, entra: r.entra, motivo: r.motivo,
    })),
  };
  return createHash('sha256').update(canonico(datos)).digest('hex');
}
