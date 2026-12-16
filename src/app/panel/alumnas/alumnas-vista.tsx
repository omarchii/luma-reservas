'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useTransition } from 'react';
import { AnchoPagina } from '@/components/kit/ancho-pagina';
import { ConLado } from '@/components/kit/con-lado';
import { useHijaAbierta } from '@/components/shell/hija-abierta';
import { isDesktop } from '@/lib/breakpoints';
import type { DiasDeFiltros, RenglonAlumna } from '@/lib/equipo/alumnas';
import type { Ficha } from '@/lib/equipo/ficha';
import type { Filtro } from '@/lib/equipo/senas';
import { alCerrarLaFicha, hrefAlumnas, hrefDeLaLista, type DireccionAlumnas, type OrigenDeFicha } from '@/lib/panel/alumnas/direccion';
import type { Miga } from '@/lib/panel/donde-estas';
import { PILA_KEY, hayAnterior, leerPila } from '@/lib/panel/regresar';
import { useDesktop } from '@/lib/use-desktop';
import type { PermissionKey } from '@/lib/permissions/catalog';
import { HojasDeAlumnasProvider } from './hojas';
import { VistaFicha } from './vista-ficha';
import { VistaLista } from './vista-lista';

/** Una lectura del servidor, ya sin el `ActionResult` (el mensaje del error es el del servidor). */
export type Leido<T> = { ok: true; data: T } | { ok: false; error: string };
/**
 * Lo que devuelve `listaAlumnas` (src/lib/equipo/alumnas.ts:44): la cuenta de cada filtro con la búsqueda aplicada, las
 * alumnas, los días de las dos reglas que nombran los filtros (`dias`, de la tarea 1: «Les quedan 7 días o menos») y
 * `total`, las activas del estudio sin la búsqueda (el antetítulo).
 */
export type ListaDeAlumnas = { total: number; cuentas: Record<Filtro, number>; alumnas: RenglonAlumna[]; dias: DiasDeFiltros };

export type AlumnasVistaProps = {
  /** La de la página; sin `alumna` si la de la dirección no es de una alumna (page.tsx). */
  direccion: DireccionAlumnas;
  permisos: PermissionKey[];
  lista: Leido<ListaDeAlumnas>;
  /** La ficha de `&alumna=`; `null` si no hay o si no es de una alumna (entonces solo la lista). */
  ficha: Leido<Ficha> | null;
};

/** ¿Hay pantalla anterior del panel en esta pestaña? La pila de rutas de la 3d (3.4, `sessionStorage`); sin ella, no. */
function hayPantallaAnterior(): boolean {
  try {
    return hayAnterior(leerPila(sessionStorage.getItem(PILA_KEY)));
  } catch {
    return false;
  }
}

/**
 * «Alumnas › Sofía» en «dónde estás» (spec 4, con columna derecha). El primer paso lleva a la lista como se ve. Mientras la
 * ficha no llega (o si no se pudo leer), «Su ficha», como la hija provisional (`src/lib/panel/hija-provisional.ts`). Si la
 * tarea 7 cambia las migas, las cambia aquí: la llamada a `useHijaAbierta` es de `AlumnasVista`, no de la ficha.
 */
function migasDeLaFicha(direccion: DireccionAlumnas, ficha: Ficha | null): Miga[] {
  return [{ etiqueta: 'Alumnas', href: hrefDeLaLista(direccion) }, { etiqueta: ficha ? ficha.alumna.name : 'Su ficha' }];
}

/**
 * Alumnas: la lista y, con una ficha, la ficha. Computadora: la ficha a la derecha (`ConLado`, corte `bajo`); si no caben
 * las dos (menos de 43rem de contenido: 1024 con el menú abierto y la letra grande), la ficha toma el lugar de la lista, como en celular
 * (`enAngosto="sola"`). Celular: la ficha es pantalla hija (toma toda la pantalla, «LÜMA» con la ✕; A5). Todo con CSS y con
 * **un solo árbol**, haya ficha o no (`lado={null}` sin ficha): la lista nunca cambia de lugar, así que no se vuelve a montar
 * al abrir o cerrar la ficha (su entrada no se repite y el buscador no pierde lo escrito ni el botón de filtros su estado).
 */
export function AlumnasVista({ direccion, permisos: lista_, lista, ficha }: AlumnasVistaProps) {
  const router = useRouter();
  const [yendo, empezar] = useTransition();
  const [abriendo, empezarFicha] = useTransition();
  const permisos = useMemo(() => new Set(lista_), [lista_]);
  // En computadora la columna cabe desde 43rem de contenido (`corte="bajo"`): a 1024 con el menú abierto (712 px) la lista se
  // angosta a nombre y seña y la ficha queda al lado, como el dibujo (`d-con`, libre-d.css:52; p2-linea.css:227-237; decidido
  // por el usuario el 2026-12-11). En el armazón del celular (tableta), la de siempre (56rem): ahí la ficha sigue tomando el
  // lugar de la lista. Antes de saber el ancho (servidor e hidratación), el de computadora: su HTML ya trae el corte final.
  const escritorio = useDesktop();
  // Contrato de A5: la ficha vive en la dirección. De dónde vino (`OrigenDeFicha`) decide qué hace cerrarla
  // (`alCerrarLaFicha`): abierta desde la lista en esta visita (push), `back()`; llegada con la ficha en la dirección (el
  // Inicio, «Su ficha» en Clases, un aviso, una liga), en celular la ✕ y el gesto regresan a la pantalla anterior del panel
  // (D-56) y en computadora «Alumnas» de «dónde estás» lleva a la lista; sin pantalla anterior, `replace` a la lista.
  const origen = useRef<OrigenDeFicha>(direccion.alumna ? 'fuera' : null);
  useEffect(() => {
    if (!direccion.alumna) origen.current = null; // ya cerrada (también con Atrás)
  }, [direccion.alumna]);
  const ir = (d: Partial<DireccionAlumnas>) => {
    // Con la ficha abierta desde la lista, cambiar el filtro o la búsqueda reescribe su entrada: detrás ya no está la lista
    // como se ve, así que cerrar pasa a `replace`. Llegada de fuera, detrás sigue la pantalla de donde venía.
    if (d.alumna && origen.current === 'lista') origen.current = null;
    empezar(() => router.replace(hrefAlumnas(d), { scroll: false }));
  };
  const abrirFicha = (id: string) => {
    const href = hrefDeLaLista(direccion, id);
    // Con otra ficha abierta, se cambia en su lugar y cerrar sigue igual (a la lista, o a la pantalla de donde venía).
    if (direccion.alumna) return empezarFicha(() => router.replace(href, { scroll: false }));
    origen.current = 'lista';
    empezarFicha(() => router.push(href, { scroll: false }));
  };
  const cerrarFicha = () => {
    const como = alCerrarLaFicha(origen.current, { computadora: isDesktop(), hayAnterior: hayPantallaAnterior() });
    origen.current = null;
    if (como === 'atras') router.back();
    else empezar(() => router.replace(hrefDeLaLista(direccion), { scroll: false }));
  };
  const abierta = ficha?.ok ? ficha.data : null;
  // Una sola llamada y siempre (también con `null`): `null` quita la hija provisional que la dirección puso en el armazón
  // (una alumna que esta persona no ve deja solo la lista). Va aquí y no en `VistaFicha`, que solo se monta con ficha.
  useHijaAbierta(ficha ? { migas: migasDeLaFicha(direccion, abierta), alCerrar: cerrarFicha } : null);
  return (
    <HojasDeAlumnasProvider contexto={{ permisos, direccion, ficha: abierta, ir, abrirFicha, cerrarFicha, yendo, abriendo }}>
      <AnchoPagina>
        <ConLado
          ladoLabel="La ficha"
          enAngosto="sola"
          corte={escritorio === false ? 'ancho' : 'bajo'}
          lado={
            ficha ? (
              // Fija (la pega `ConLado`) y nunca más alta que la ventana: una ficha alta baja por su cuenta, sin barra a la vista
              // (p2-linea.css:242-246), y su final se alcanza sin llegar al final de la lista (hallazgo 8 de la revisión de la 7 y la 8).
              // Sin `overscroll-contain` (falla 3 de la primera crítica, 2026-12-15): antes de pegarse arriba, la ficha empieza a la
              // altura del título y su final queda bajo la orilla de la ventana; al acabar de bajar, la rueda pasa a la página, que
              // la sube hasta pegarla y enseña ese final. Con `contain` la rueda se quedaba ahí y había que sacar el ratón.
              <div
                data-columna="ficha"
                className="flex min-w-0 flex-col gap-[1.125rem] @min-[56rem]:max-h-[calc(100dvh-3rem)] lg:@min-[43rem]:max-h-[calc(100dvh-3rem)] @min-[56rem]:overflow-y-auto lg:@min-[43rem]:overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden [&>*]:shrink-0"
              >
                <VistaFicha ficha={abierta} error={ficha.ok ? null : ficha.error} />
              </div>
            ) : null
          }
        >
          <VistaLista lista={lista.ok ? lista.data : null} error={lista.ok ? null : lista.error} />
        </ConLado>
      </AnchoPagina>
    </HojasDeAlumnasProvider>
  );
}
