'use client';

import { WifiOff } from 'lucide-react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useRef, useTransition } from 'react';
import { AnchoPagina } from '@/components/kit/ancho-pagina';
import { useLectura } from '@/components/panel/use-lectura';
import { Button } from '@/components/ui/button';
import { hrefAlumnas, hrefDeLaLista, leerDireccionAlumnas, type DireccionAlumnas } from '@/lib/panel/alumnas/direccion';
import type { PermissionKey } from '@/lib/permissions/catalog';
import { Tropiezo, useReintentar } from '../clases/tropiezo';
import { puedeEnAlumnasAction } from './actions';
import type { ContextoDeAlumnas } from './contexto';
import { HojasDeAlumnasProvider } from './hojas';
import { Cabeza } from './vista-lista';

/**
 * Si algo de la página tronó. «Intentar de nuevo» vuelve a pedir la pantalla (`retry`, Next 16; como Clases). Next solo
 * quita el error al cambiar de pantalla, no al cambiar `?filtro=`, `&q=` o `&alumna=`: si la persona cambia la dirección,
 * se quita aquí (lo nuevo ya viene leído; si también falla, vuelve a salir). El `Tropiezo` es el de la pantalla de Clases (B2).
 *
 * Arriba del aviso, la cabeza de la lista (apartados A, punto 4, aprobado el 2026-12-12: `a-error`, «Como la lista»):
 * «El estudio» (aún no se sabe cuántas hay), «Alumnas», el buscador (también en celular, como el dibujo) y «Alumna nueva».
 * Buscar cambia la dirección y con eso se quita el error. Esta pantalla no recibe nada del servidor: si sale «Alumna nueva»
 * lo pregunta aparte (`puedeEnAlumnasAction`); mientras no contesta, no sale, como al cargar (`loading.tsx`).
 */
export default function ErrorDeAlumnas({ retry, reset }: { error: unknown; retry: () => void; reset: () => void }) {
  const [pendiente, reintentar] = useReintentar(retry);
  const sp = useSearchParams();
  const busqueda = sp.toString();
  const conEsta = useRef(busqueda);
  useEffect(() => {
    if (conEsta.current === busqueda) return;
    conEsta.current = busqueda;
    reset();
  }, [busqueda, reset]);

  const router = useRouter();
  const [yendo, empezar] = useTransition();
  const direccion = useMemo<DireccionAlumnas>(() => leerDireccionAlumnas(Object.fromEntries(new URLSearchParams(busqueda))), [busqueda]);
  const lectura = useLectura('alta', puedeEnAlumnasAction);
  const alta = lectura?.tipo === 'lista' && lectura.datos.alta;
  const contexto = useMemo<ContextoDeAlumnas>(
    () => ({
      permisos: new Set<PermissionKey>(alta ? ['alumnas.alta'] : []),
      direccion,
      ficha: null,
      ir: (d) => empezar(() => router.replace(hrefAlumnas(d), { scroll: false })),
      // Al darla de alta (o «Abrir su ficha» del correo de otra), a su ficha sobre la lista.
      abrirFicha: (id) => router.push(hrefDeLaLista(direccion, id), { scroll: false }),
      cerrarFicha: () => router.replace(hrefDeLaLista(direccion), { scroll: false }),
      yendo,
      abriendo: false,
    }),
    [alta, direccion, router, yendo],
  );

  return (
    <HojasDeAlumnasProvider contexto={contexto}>
      {/* La misma caja que la lista (`VistaLista`, `loading.tsx`): el tope de 1280 y `@container/lista`, que decide dónde va el buscador. */}
      <AnchoPagina>
        <section aria-label="Alumnas" className="@container/lista flex min-w-0 flex-col gap-4 lg:gap-6">
          <Cabeza antetitulo="El estudio" buscadorEnCelular />
          <Tropiezo
            alerta
            icono={<WifiOff aria-hidden />}
            titulo="No pudimos traer a las alumnas"
            texto="Revisa tu internet y vuelve a intentar."
            accion={
              <Button variant="secondary" loading={pendiente} onClick={reintentar}>
                Intentar de nuevo
              </Button>
            }
          />
        </section>
      </AnchoPagina>
    </HojasDeAlumnasProvider>
  );
}
