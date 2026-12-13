'use client';

import { Popover } from '@base-ui/react/popover';
import { Bell, WifiOff, X } from 'lucide-react';
import { usePathname } from 'next/navigation';
import { useId, useRef, useState } from 'react';
import { avisosDeLaCampanaAction } from '@/app/panel/avisos/actions';
import { AvisosLista } from '@/app/panel/avisos/avisos-lista';
import { MarkAllReadButton } from '@/app/panel/avisos/mark-all-read-button';
import { EmptyState } from '@/components/kit/empty-state';
import { buttonVariants } from '@/components/ui/button';
import type { AvisoFila } from '@/lib/panel/avisos-fila';
import { siRedirige } from '@/lib/panel/sin-sesion';

type Estado = { que: 'cargando' } | { que: 'error' } | { que: 'listo'; avisos: AvisoFila[]; puedeMarcar: boolean };

/** `.c-hueso` (libre-c.css:49): marfil oscuro, radio 8 y 10 arriba de cada uno. */
const HUESO = 'luma-skel block rounded-[0.5rem]';

/**
 * Avisos en computadora (bloque 5, `avisos`): se despliegan bajo la campana. Se piden al abrir; al tocar un aviso se
 * cierra (`alAbrir`, aunque lleve a la misma pantalla) y también si cambia la pantalla por otro lado. Alto máximo, el
 * de la ventana menos 100 (`.b5-pop`, p5-linea.css:144). Atrapa el foco mientras está abierto; Esc y la ✕ lo cierran y
 * el foco regresa a la campana (Popover). Sin «dónde estás» (D-55).
 */
export function AvisosDesplegable({ etiqueta, className, children }: { etiqueta: string; className: string; children: React.ReactNode }) {
  const tituloId = useId();
  const [abierto, setAbierto] = useState(false);
  const campana = useRef<HTMLButtonElement>(null);
  const [estado, setEstado] = useState<Estado>({ que: 'cargando' });
  // Si se pide dos veces (abrir y luego «Marcar todos»), solo cuenta la última respuesta.
  const pedido = useRef(0);
  const pathname = usePathname();
  const [ruta, setRuta] = useState(pathname);
  if (pathname !== ruta) {
    setRuta(pathname);
    if (abierto) setAbierto(false);
  }

  /** `callado`: vuelve a pedirlos sin quitar los que se ven (tras «Marcar todos»). */
  async function cargar({ callado = false } = {}) {
    const este = ++pedido.current;
    if (!callado) setEstado({ que: 'cargando' });
    let siguiente: Estado;
    try {
      const r = await avisosDeLaCampanaAction();
      siguiente = r.ok ? { que: 'listo', ...r.data } : { que: 'error' };
    } catch (e) {
      await siRedirige(e);
      siguiente = { que: 'error' };
    }
    if (este === pedido.current) setEstado(siguiente);
  }

  return (
    <Popover.Root
      open={abierto}
      modal="trap-focus"
      onOpenChange={(o) => {
        setAbierto(o);
        if (o) void cargar();
      }}
    >
      <Popover.Trigger ref={campana} aria-label={etiqueta} className={className}>
        {children}
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner side="bottom" align="end" sideOffset={8} collisionPadding={12} className="z-[60]">
          {/* .b5-pop (p5-linea.css:144): 400, `8 20 10`, radio 24, la sombra con su línea. Baja 14 y aparece en .22 s (b5x-baja, p5-v2.css:229, 253). */}
          <Popover.Popup className="flex max-h-[min(calc(100dvh-6.25rem),var(--available-height))] w-[25rem] flex-col overflow-y-auto overscroll-contain rounded-[1.5rem] bg-surface px-5 pt-2 pb-2.5 text-ink shadow-[0_0_0_1px_var(--line),0_24px_60px_-20px_rgba(44,44,44,.3)] outline-none transition-[opacity,translate] duration-[220ms] ease-ui data-starting-style:-translate-y-3.5 data-starting-style:opacity-0 data-ending-style:opacity-0 motion-reduce:transition-none">
            {/* Cabecera de 56, gap 10, título de 22 y la ✕ de 40 con su borde (p5-linea.css:145-147). */}
            <header className="flex min-h-14 items-center gap-2.5">
              <Popover.Title id={tituloId} tabIndex={-1} className="flex-1 font-heading text-[1.375rem] outline-none">
                Avisos
              </Popover.Title>
              {estado.que === 'listo' && estado.puedeMarcar && <MarkAllReadButton titleId={tituloId} alTerminar={() => cargar({ callado: true })} />}
              <Popover.Close
                aria-label="Cerrar los avisos"
                className="grid size-10 flex-none place-items-center rounded-full shadow-[inset_0_0_0_1px_var(--line)] outline-none hover:text-em focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid focus-visible:outline-ink motion-safe:transition-[color,scale] motion-safe:duration-200 motion-safe:ease-ui motion-safe:active:scale-[.94]"
              >
                <X aria-hidden className="size-5" />
              </Popover.Close>
            </header>
            {/* Siempre está: así el lector anuncia «Cargando…» también al intentar de nuevo. */}
            <span role="status" className="sr-only">
              {estado.que === 'cargando' && 'Cargando…'}
            </span>
            {estado.que === 'cargando' ? (
              // Con la forma de lo que viene: un renglón de 18 al 70 % y dos de 44 (p5-linea.js:253).
              <div aria-hidden className="flex flex-col gap-2.5 pt-2.5">
                <span className={`${HUESO} h-[1.125rem] w-[70%]`} />
                <span className={`${HUESO} h-11`} />
                <span className={`${HUESO} h-11`} />
              </div>
            ) : estado.que === 'error' ? (
              <EmptyState
                enTarjeta
                sinArco
                className="px-2 py-9"
                icon={<WifiOff />}
                title="No se pudieron cargar"
                action={
                  <button type="button" className={buttonVariants({ variant: 'outline' })} onClick={() => void cargar()}>
                    Intentar de nuevo
                  </button>
                }
              >
                <p>Revisa tu internet y vuelve a intentar.</p>
              </EmptyState>
            ) : estado.avisos.length === 0 ? (
              // Vacío con `36 8` (p5-linea.css:150).
              <EmptyState enTarjeta className="px-2 py-9" icon={<Bell />} title="Todo en calma">
                <p>Cuando haya algo para ti, te avisamos aquí y en la campana.</p>
              </EmptyState>
            ) : (
              <AvisosLista avisos={estado.avisos} alAbrir={() => setAbierto(false)} volverA={() => campana.current} />
            )}
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}
