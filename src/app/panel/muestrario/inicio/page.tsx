import { studioDate } from '@/lib/booking/time';
import { saludoBase } from '@/lib/equipo/inicio/saludo';
import { addDays, studioInstant } from '@/lib/booking/time';
import { ordenarTarjetas, type Tarjeta } from '@/lib/equipo/inicio/te-esperan';
import { requireMember } from '@/lib/session';
import type { PermissionKey } from '@/lib/permissions/catalog';
import { dosEnPcDe } from '@/lib/panel/inicio-puesto';
import { circulosDe, destinosDe } from '../../inicio/circulos';
import { ArmazonDelPuesto } from '../../inicio/dia';
import { FormaDelPuesto } from '../../inicio/forma-del-puesto';
import { VistaRenglonesDePuesto } from '../../inicio/inicio-puesto';
import { Saludo } from '../../inicio/saludo';
import { ErrorDelDia } from '../../inicio/error-del-dia';
import { FormaDelDia } from '../../inicio/formas';
import { HacerAlgo } from '../../inicio/hacer-algo';
import { ErrorDeSeccion } from '../../inicio/seccion';
import { ListaTeEsperan, TeEsperan } from '../../inicio/te-esperan';
import { deLaPublicacion } from '../../inicio/te-esperan-textos';
import { titulosDeClases } from '../../inicio/titulos';
import { puertaDelMuestrario } from '../datos';
import { ClasesDeMuestra } from './clases';
import { HojasArmadas } from './hojas-armadas';
import { MuestraCelebrar } from './muestra-celebrar';
import { NumerosArmados } from './numeros-armados';

/** Tres «Su clase cambió» con avisos que no existen: «Ya lo vi» no guarda nada y la tarjeta se va igual. */
const cambios = (hoy: string, now: Date): Tarjeta[] =>
  [1, 2, 3].map((n) => ({
    tipo: 'su_clase', classId: `c${n}`, localDate: hoy, startsAt: now,
    message: `Tu clase de las ${n}:00 PM pasó a las ${n}:30 PM.`, notificationIds: [`00000000-0000-4000-8000-00000000000${n}`],
  }));

/** Tres cambios de perfil por revisar (los del dibujo del bloque 13, `ESP13`): «Revisar» lleva a Equipo. */
const perfiles = (now: Date): Tarjeta[] =>
  (
    [
      ['Mary Tere', ['la presentación', 'la foto']],
      ['José', ['la presentación']],
      ['Ross', ['la foto']],
    ] as const
  ).map(([nombre, changes], i) => ({ tipo: 'perfil', id: `r${i}`, createdAt: now, nombre, teamMemberId: `m${i}`, changes: [...changes] }));

/** Una pausa y dos avisos que no existen: al abrir su hoja, el servidor dice que ya no hacen falta y la tarjeta se va. */
const conHoja = (hoy: string, now: Date): Tarjeta[] => [
  ...(['Natalia', 'Regina'] as const).map((name, i) => ({
    tipo: 'no_se_entero' as const, avisoId: `00000000-0000-4000-8000-00000000000${i + 1}`, que: 'clase_cancelada' as const, startsAt: now,
    alumna: { id: name, name, lastName: 'Prueba' }, clase: { id: 'c', localDate: hoy, time: '19:00' },
  })),
  { tipo: 'pausa', id: '00000000-0000-4000-8000-000000000003', createdAt: now, alumna: { name: 'Mariana', lastName: 'Prueba' }, desde: hoy, hasta: hoy, reason: null },
];

/**
 * La escena del aviso de pagos por revisar (`p16ini`, DIBUJO-q §4.1): la tarjeta de pagos (5 o 1) y las de Gerencia en un
 * día normal del dibujo (`tarj8('ger', 'normal')`): Natalia no se ha enterado, Mariana pide congelar y Mary Tere propuso un
 * cambio. Avisos y solicitudes que no existen: «Revisar» de pagos sí lleva a «Por revisar».
 */
const conPagos = (cuantas: number, hoy: string, now: Date): Tarjeta[] =>
  ordenarTarjetas([
    { tipo: 'pagos', cuantas },
    {
      tipo: 'no_se_entero', avisoId: '00000000-0000-4000-8000-000000000001', que: 'clase_cancelada', startsAt: studioInstant(hoy, '19:00'),
      alumna: { id: 'natalia', name: 'Natalia', lastName: 'Burgos' }, clase: { id: 'c', localDate: hoy, time: '19:00' },
    },
    { tipo: 'pausa', id: '00000000-0000-4000-8000-000000000003', createdAt: new Date(+now - 2 * 3_600_000), alumna: { name: 'Mariana', lastName: 'Ortiz' }, desde: addDays(hoy, 5), hasta: addDays(hoy, 12), reason: 'viaje' },
    { tipo: 'perfil', id: 'r0', createdAt: new Date(+now - 3_600_000), nombre: 'Mary Tere', teamMemberId: 'm0', changes: ['la presentación', 'la foto'] },
  ]);

/**
 * Los estados del Inicio que no salen solos: `?estado=carga` (lo que se ve mientras se lee el día), `error` (no se pudo
 * leer), `seccion` (una sección que falló, con su «Intentar de nuevo» de verdad), `clases` (otra, con un título para cada
 * ancho), `te-esperan` (otra, que al leerse trae sus tarjetas), `aldia` («Nada te espera», y «Hacer algo» con todos los
 * círculos de esa persona, también los que esperan su pantalla; con ficha y clase de hoy, solo la coach) y `cambios` (lo
 * mismo, con tres clases que cambiaron). `hojas`: lo mismo, con tres tarjetas cuya hoja ya no aplica; `hojas-armadas`: las
 * hojas de «Te esperan» con datos armados (hojas-armadas.tsx). `numeros` y `sin-seguimiento`: los números con datos armados
 * (numeros-armados.tsx). `celebrar`, `celebrar-una` y `celebrar-muchas`: «Para celebrar hoy», también armado
 * (muestra-celebrar.tsx). `publicar-fallo`: «Te esperan» con la última publicación fallida y tres cambios pendientes
 * (tarjetas de `hojas`; «Revisar» abre lo de siempre). `publicar-fallo-sin`: falló y ya no queda nada que publicar, así que
 * no sale nada de publicar (decisión del usuario en el J3): las mismas tarjetas, sin la de publicar. `pagos` (con `n=1`, una
 * sola): «Te esperan» con el aviso de pagos por revisar primero y la escena del dibujo (`conPagos`), sin la tarjeta de publicar.
 * El Inicio no lleva nada de prueba.
 *
 * Donde salen «Hacer algo» y «Te esperan», van en el orden del Inicio (dia.tsx; ELECCIONES-P9, vuelta 5): en celular y
 * tableta «Hacer algo» primero, también en el documento; en computadora «Te esperan» a la izquierda y «Hacer algo» a la derecha.
 */
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await puertaDelMuestrario();
  const { estado, quien, que, hora, coach, te, cam, perfil, carga, atajos, n } = await searchParams;
  // Las clases de hoy y la semana de la coach, a la hora del dibujo (clases.tsx); `coach=tarde`, la coach de la tarde.
  if (estado === 'hoy') return <ClasesDeMuestra quien={quien === 'coach' ? 'coach' : 'estudio'} que={que} hora={hora} deTarde={coach === 'tarde'} />;
  const member = await requireMember();
  const permisos = [...member.permissions];
  const now = new Date();
  const yo = saludoBase(member.name, now);
  if (estado === 'error') return <ErrorDelDia yo={yo} />;
  if (estado === 'seccion') return <ErrorDeSeccion seccion="ultimo" titulo="Lo último" quien="estudio" permisos={permisos} />;
  if (estado === 'clases') return <ErrorDeSeccion seccion="clases" {...titulosDeClases('estudio')} quien="estudio" permisos={permisos} />;
  if (estado === 'te-esperan') return <ErrorDeSeccion seccion="te-esperan" titulo="Te esperan" quien="estudio" permisos={permisos} />;
  if (estado === 'hojas-armadas') return <HojasArmadas />;
  if (estado === 'puesto') {
    // El Inicio de un puesto sin clases ni alumnas (bloque 13) con lo que no sale solo: `te` (una, tres o nocargo), `cam`
    // (cuántos cambios por publicar dice «Tu página»), `perfil=si` (con su ficha: «Mi perfil»), `atajos=no` (con solo los textos
    // en vez de Galería, Equipo y Estudio: sin «Hacer algo») y `carga=si` (su cargando).
    const hoy = studioDate(now);
    const conPerfil = perfil === 'si';
    const sinAtajos = new Set<PermissionKey>(atajos === 'no' ? ['galeria.editar', 'equipo.editar', 'estudio.ver'] : []);
    const suyos = new Set<PermissionKey>([...member.permissions, ...(conPerfil ? (['perfil.proponer'] as const) : []), ...(atajos === 'no' ? (['textos.editar'] as const) : [])].filter((k) => !sinAtajos.has(k)));
    const lista = [...suyos];
    const circulos = circulosDe({ permisos: suyos, destinos: destinosDe(suyos), conFicha: conPerfil, hoy, sigue: null });
    if (carga === 'si') return <FormaDelPuesto atajos={circulos.length} />;
    const tarjetas = te === 'una' ? perfiles(now).slice(0, 1) : te === 'tres' ? perfiles(now) : [];
    return (
      <ArmazonDelPuesto
        atajos={circulos.length}
        saludo={<Saludo saludo={{ ...yo, quien: 'otro', dia: null }} />}
        hacerAlgo={circulos.length > 0 ? <HacerAlgo circulos={circulos} hoy={hoy} dias={[hoy]} permisos={lista} /> : null}
        teEsperan={te === 'nocargo' ? <ErrorDeSeccion seccion="te-esperan" titulo="Te esperan" quien="otro" permisos={lista} /> : <TeEsperan datos={tarjetas} quien="otro" permisos={lista} ahora={now} />}
        renglones={<VistaRenglonesDePuesto cambios={Number(cam ?? 0)} dosEnPc={dosEnPcDe(circulos.length)} />}
      />
    );
  }
  if (estado === 'aldia' || estado === 'cambios' || estado === 'hojas' || estado === 'publicar-fallo' || estado === 'publicar-fallo-sin' || estado === 'pagos') {
    const hoy = studioDate(now);
    const esCoach = member.permissions.has('clases.ver_propias') && !member.permissions.has('clases.ver_todas');
    const circulos = circulosDe({ permisos: member.permissions, destinos: { clases: true, alumnas: true, alta: true }, conFicha: esCoach, hoy, sigue: esCoach ? { id: '0', localDate: hoy } : null });
    const datos = estado === 'cambios' ? cambios(hoy, now) : estado === 'aldia' ? [] : estado === 'pagos' ? conPagos(n === '1' ? 1 : 5, hoy, now) : conHoja(hoy, now);
    const props = { datos, quien: 'estudio', permisos, ahora: now } as const;
    return (
      <div className="flex flex-col gap-3 lg:grid lg:grid-cols-[minmax(0,1fr)_23.25rem] lg:items-start lg:gap-6">
        <div className="min-w-0 lg:col-start-2 lg:row-start-1">
          <HacerAlgo circulos={circulos} hoy={hoy} dias={[hoy]} permisos={permisos} />
        </div>
        <div className="min-w-0 lg:col-start-1 lg:row-start-1">
          {estado === 'pagos' ? (
            <ListaTeEsperan {...props} publicar={null} />
          ) : estado === 'publicar-fallo' || estado === 'publicar-fallo-sin' ? (
            <ListaTeEsperan {...props} publicar={deLaPublicacion({ canPublish: true, count: estado === 'publicar-fallo' ? 3 : 0, lastFailed: { numero: 1 }, running: null })} />
          ) : (
            <TeEsperan {...props} />
          )}
        </div>
      </div>
    );
  }
  if (estado === 'celebrar' || estado === 'celebrar-una' || estado === 'celebrar-muchas') {
    const cuales = estado === 'celebrar' ? 'cuatro' : estado === 'celebrar-una' ? 'una' : 'muchas';
    const quien = member.permissions.has('clases.ver_todas') ? 'estudio' : 'coach';
    return (
      <div className="@container">
        {/* Su columna, como en el Inicio (dia.tsx). */}
        <div className="lg:@min-[43rem]:mr-[24.75rem]">
          <MuestraCelebrar cuales={cuales} quien={quien} permisos={permisos} ahora={now} />
        </div>
      </div>
    );
  }
  if (estado === 'numeros' || estado === 'sin-seguimiento') return <NumerosArmados sin={estado === 'sin-seguimiento'} />;
  return <FormaDelDia yo={yo} />;
}
