'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState, useTransition } from 'react';
import { AnchoPagina } from '@/components/kit/ancho-pagina';
import { ConLado } from '@/components/kit/con-lado';
import { pedirSalir } from '@/components/kit/guardar';
import { useHijaAbierta } from '@/components/shell/hija-abierta';
import type { ClaseEquipo } from '@/lib/equipo/dia';
import type { SemanaEquipo } from '@/lib/equipo/semana';
import { nombreDeClase, tituloDeClases } from '@/lib/panel/clases/dia';
import { alAbrirClase, alCerrarClase, hrefClases, lunesDe, type DireccionClases } from '@/lib/panel/clases/direccion';
import { claseQueSeVe, limitesDeLectura } from '@/lib/panel/clases/reloj';
import type { VentanaDeDias } from '@/lib/panel/clases/ventana';
import type { PermissionKey } from '@/lib/permissions/catalog';
import { DiasCelular } from './dias-celular';
import { HojasDeClasesProvider } from './hojas';
import { useDondeIba } from './use-donde-iba';
import { useAhora, useReleer } from './use-reloj';
import { VistaClase } from './vista-clase';
import { VistaDia } from './vista-dia';
import { VistaSemana } from './vista-semana';

/** Una lectura del servidor, ya sin el `ActionResult` (el mensaje del error es el del servidor). */
export type Leido<T> = { ok: true; data: T } | { ok: false; error: string };

export type ClasesVistaProps = {
  direccion: DireccionClases;
  ventana: VentanaDeDias;
  permisos: PermissionKey[];
  dia: Leido<ClaseEquipo[]>;
  /** Los días de la semana de `dia` cerrados enteros (`diasCerradosAction`): en los siete días no dicen «Sin abrir». Sin leer, ninguno. */
  cerrados?: readonly string[];
  /** La clase de `&clase=`; `null` si no hay o si esta persona no la ve (entonces solo el día: contrato del Inicio). */
  clase: Leido<ClaseEquipo> | null;
  /** Solo con `vista=semana`. */
  semana: Leido<SemanaEquipo> | null;
  /** La foto del estudio para la semana (la primera de la galería); sin foto, arena. */
  foto: string | null;
  /** La hora del servidor al leer todo lo de arriba, en milisegundos. */
  leido: number;
};

/**
 * Clases: decide qué se ve. Celular: los días que se recorren y el día; una clase abierta es pantalla hija (toma toda la
 * pantalla, «LÜMA» con la ✕). Computadora: el día y, con una clase, la clase a la derecha (`ConLado`); si no cabe (a 1024
 * con el menú abierto), la clase toma el lugar del día, como en celular. La semana es solo de computadora: en celular, con
 * `vista=semana`, sigue el día. Todo con CSS: una sola copia de cada vista, sin parpadeo al medir.
 *
 * El día va siempre en el mismo lugar del árbol, con y sin clase y también en la semana: React no lo vuelve a montar, así
 * que al cerrar la clase el foco regresa a la tarjeta que se tocó (`enfocarAlCerrar`) y el día conserva su estado.
 */
export function ClasesVista({ direccion, ventana, permisos: lista, dia, cerrados, clase, semana, foto, leido }: ClasesVistaProps) {
  const router = useRouter();
  const [yendo, empezar] = useTransition();
  const permisos = useMemo(() => new Set(lista), [lista]);
  const titulo = tituloDeClases(permisos);
  const [destino, setDestino] = useState<{ dia?: string; clase?: string }>({});
  const viajar = (a: { dia?: string; clase?: string }, navegar: () => void) => {
    setDestino(a);
    empezar(navegar);
  };
  // Con la nota a medias, primero se pregunta («¿Salir sin guardar?»); `cerrarClase` no, que ya viene de ahí (la ✕, el gesto
  // y «dónde estás» preguntan antes de llamarla).
  const alSalir = (salir: () => void) => {
    if (!pedirSalir(salir)) salir();
  };
  const ir = (d: Partial<DireccionClases>) => alSalir(() => viajar({ dia: d.dia }, () => router.push(hrefClases(d), { scroll: false })));
  const enSemana = direccion.vista === 'semana';
  const conClase = !enSemana && clase !== null;
  // Si falla volver a leer la misma clase, se queda la que ya se veía, con lo que tenga a medias, y se vuelve a pedir cada minuto
  // hasta que conteste (`useReleer`).
  const [previa, setPrevia] = useState(() => claseQueSeVe(conClase ? clase : null, direccion.clase, null));
  const abierta = claseQueSeVe(conClase ? clase : null, direccion.clase, previa);
  if (abierta !== previa) setPrevia(abierta);
  const deAntes = abierta !== null && !clase?.ok;
  // Contrato de A5 (madre, «Cómo funciona», punto 4): la clase vive en la dirección. Si se abrió desde el día en esta visita
  // (push), cerrar es `router.back()`; si se llegó directo (un aviso, el Inicio), `replace` al día. Así la ✕, el gesto, el
  // primer paso de «dónde estás» y Atrás dejan lo mismo, el día, sin una entrada de más.
  // Se guarda cuál: un aviso puede abrir otra encima. Se mira la clase que se ve, no la de la dirección.
  const enPantalla = conClase ? direccion.clase : null;
  const recordarElDia = useDondeIba(enPantalla);
  const abiertaAqui = useRef<string | null>(null);
  useEffect(() => {
    if (!conClase) abiertaAqui.current = null; // ya cerrada (también con Atrás)
  }, [conClase]);
  const abrirClase = (id: string) => {
    if (id === abierta?.id && !yendo) return; // ya está a la vista: no hay a dónde ir ni qué preguntar
    alSalir(() => {
      const href = hrefClases({ dia: direccion.dia, clase: id });
      const { como, aqui } = alAbrirClase({ aqui: abiertaAqui.current, abierta: enPantalla, nueva: id });
      abiertaAqui.current = aqui;
      if (enPantalla === null) recordarElDia();
      viajar({ clase: id }, () => router[como](href, { scroll: false }));
    });
  };
  const cerrarClase = () => {
    const como = alCerrarClase({ aqui: abiertaAqui.current, abierta: enPantalla });
    abiertaAqui.current = null;
    if (como === 'back') router.back();
    else viajar({}, () => router.replace(hrefClases({ dia: direccion.dia }), { scroll: false }));
  };
  // `null` también se dice: con una clase que esta persona no ve, quita la provisional que la dirección puso en el armazón.
  useHijaAbierta(
    conClase
      ? { migas: [{ etiqueta: titulo, href: hrefClases({ dia: direccion.dia }) }, { etiqueta: abierta ? nombreDeClase(abierta) : 'La clase' }], alCerrar: cerrarClase }
      : null,
  );
  const ahora = useAhora(leido);
  // Al terminar una clase, al abrir la lista de una suya y a medianoche, lo que contestó el servidor deja de valer: se vuelve a leer una vez.
  const limites = useMemo(() => limitesDeLectura([...(dia.ok ? dia.data : []), ...(abierta ? [abierta] : [])], ventana), [dia, abierta, ventana]);
  const ocupar = useReleer({ limites, leido, ahora, yendo, fallo: deAntes });
  return (
    <HojasDeClasesProvider contexto={{ permisos, ventana, dia: direccion.dia, titulo, ir, abrirClase, cerrarClase, yendo, yendoA: yendo && destino.dia && destino.dia !== direccion.dia ? destino.dia : null, yendoAClase: yendo && destino.clase && destino.clase !== direccion.clase ? destino.clase : null, ahora, ocupar }}>
      <AnchoPagina>
        {enSemana && (
          <div className="hidden lg:block">
            <VistaSemana
              semana={semana?.ok ? semana.data : null}
              error={semana && !semana.ok ? semana.error : null}
              lunes={direccion.semana ?? lunesDe(direccion.dia)}
              dia={direccion.dia}
              foto={foto}
            />
          </div>
        )}
        <ConLado
          className={enSemana ? 'lg:hidden' : undefined}
          ladoLabel="La clase"
          enAngosto="sola"
          lado={conClase ? <VistaClase clase={abierta} error={clase.ok || abierta ? null : clase.error} alCerrar={cerrarClase} /> : null}
        >
          <div className="lg:hidden">
            <DiasCelular dia={direccion.dia} />
          </div>
          <VistaDia dia={direccion.dia} clases={dia.ok ? dia.data : null} error={dia.ok ? null : dia.error} cerrados={cerrados} claseAbierta={abierta?.id ?? null} />
        </ConLado>
      </AnchoPagina>
    </HojasDeClasesProvider>
  );
}
