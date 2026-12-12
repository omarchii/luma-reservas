'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { AvisoListo, type Aviso } from '@/components/alumna/aviso-listo';
import { BorrarSalud } from '@/components/alumna/cuenta/borrar-salud';
import { CuentaCabeza } from '@/components/alumna/cuenta/cabeza';
import { EsqueletoDatos, EsqueletoTuSalud } from '@/components/alumna/cuenta/esqueleto-datos';
import { TuSaludForm } from '@/components/alumna/cuenta/tu-salud';
import { useDesktop } from '@/components/alumna/use-desktop';
import { SALUD_TEXTOS, type SaludVista } from '@/lib/alumna/mis-datos';
import { pedirAbrirSalud } from '../datos/abrir-salud';

type Props = { salud: SaludVista };

/**
 * /cuenta/salud: en celular, la página de Tu salud. En computadora pasa a /cuenta/datos con `router.replace` (sin
 * recargar), y Mis datos abre ahí la ventana (`pedirAbrirSalud`): así guardar, borrar y cualquier cambio después pasan en la
 * vista de `datos` y su aviso de «Listo» no se pierde (B1 de la revisión del 2026-12-04). Mientras no se sabe el ancho,
 * y en computadora hasta que llega Mis datos, el esqueleto. Nunca dos formularios a la vez.
 */
export function SaludRuta({ salud }: Props) {
  const desktop = useDesktop();
  const router = useRouter();
  useEffect(() => {
    if (!desktop) return;
    pedirAbrirSalud();
    router.replace('/cuenta/datos', { scroll: false });
  }, [desktop, router]);
  if (desktop === null) return <EsqueletoTuSalud />;
  if (desktop) return <EsqueletoDatos />;
  return <TuSaludPagina salud={salud} />;
}

function TuSaludPagina({ salud }: { salud: SaludVista }) {
  const router = useRouter();
  const [borrar, setBorrar] = useState(false);
  // Ya borrado, la página se queda (sin «Borrar mis datos de salud», que abrió la pregunta): el foco va a su título.
  const pagina = useRef<HTMLDivElement>(null);
  const [aviso, setAviso] = useState<Aviso | null>(null);
  // El formulario se vuelve a montar cuando llega lo leído de nuevo (`router.refresh()` trae otro objeto `salud`), con
  // lo guardado. Se cuenta con un número y no con los datos: la lesión no va dentro de una `key` (revisión del
  // 2026-12-04, M3). Es el patrón de «guardar el prop de antes» de React, sin efecto.
  const [visto, setVisto] = useState(salud);
  const [vuelta, setVuelta] = useState(0);
  if (salud !== visto) {
    setVisto(salud);
    setVuelta((n) => n + 1);
  }
  const listo = (texto: string) => {
    router.refresh();
    setAviso({ texto, n: Date.now() });
  };

  return (
    // Al volver a guardar (el `submit` del formulario sube hasta aquí) se quita el «Listo» de antes: si este guardado
    // falla, no se queda arriba diciendo que todo salió bien (caso 28 de Fable, 2026-12-05). Igual al abrir la pregunta
    // de borrar.
    <div ref={pagina} className="flex w-full flex-col gap-4" onSubmit={() => setAviso(null)}>
      <CuentaCabeza et="Tu salud" titulo="Tu salud" lead="Cuéntale a tu coach cómo llegas." regresa={{ href: '/cuenta/datos', nombre: 'Mis datos' }} />
      {/* `.f2-sft`: la tarjeta blanca con 18 × 16 de relleno; la casilla va fuera, debajo. */}
      <TuSaludForm
        key={vuelta}
        salud={salud}
        tarjetaClassName="rounded-[24px] border border-transparent bg-(--a-card) px-4 py-[18px] shadow-(--a-card-shadow)"
        onGuardada={() => listo(SALUD_TEXTOS.guardada)}
        onBorrar={() => {
          setAviso(null);
          setBorrar(true);
        }}
      />
      <BorrarSalud
        open={borrar}
        focoAlBorrar={() => {
          const titulo = pagina.current?.querySelector<HTMLHeadingElement>('h1') ?? null;
          // El título no se alcanza con Tab; solo recibe el foco desde aquí.
          titulo?.setAttribute('tabindex', '-1');
          return titulo;
        }}
        onClose={() => setBorrar(false)}
        onBorrada={() => {
          setBorrar(false);
          listo(SALUD_TEXTOS.borrada);
        }}
      />
      {/* Fuera de todo lo que se anima con `transform`: lo `fixed` de adentro se mide contra la pantalla. */}
      <AvisoListo aviso={aviso} onClose={() => setAviso(null)} />
    </div>
  );
}
