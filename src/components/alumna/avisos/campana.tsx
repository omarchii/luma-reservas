'use client';

import { Bell, X } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useId, useRef, useState } from 'react';
import { useAvisos } from '@/components/alumna/avisos/avisos-contexto';
import { Bandeja } from '@/components/alumna/avisos/bandeja';
import { CIRCULO_CAMPANA } from '@/components/alumna/cerrar-hija';
import { tocoLaX, useRegreso, volver } from '@/components/alumna/rastro';
import { useSalidaDelGesto } from '@/components/alumna/regresar-gesto';
import { aTextLink } from '@/components/alumna/text-link';
import type { BandejaVista } from '@/lib/avisos/bandeja';
import { cuantosNuevos } from '@/lib/avisos/bandeja-vista';
import { useEnCliente } from '@/lib/use-en-cliente';
import { cn } from '@/lib/utils';

/** `.camp`: 44 px, blanca con la sombra de tarjeta (la misma de la ✕ de las páginas hijas). */
const REDONDA = CIRCULO_CAMPANA;

/** El punto de nuevos (`.camp .nb.pt`): 8 px en tierra, con un aro del color de la campana. */
function Punto() {
  return <i aria-hidden className="absolute top-[7px] right-2 size-2 rounded-full bg-em shadow-[0_0_0_2px_var(--a-card)]" />;
}

const nombre = (n: number) => (n ? `Tus avisos, ${cuantosNuevos(n)}` : 'Tus avisos');

/** Si se llegó a Tus avisos tocando la campana: entonces crece desde la ✕ (`useDesdeCampana`). */
const DESDE_CAMPANA = 'luma-avisos-desde-campana';

/**
 * `sessionStorage` puede fallar (Safari privado viejo, almacenamiento bloqueado): entonces Tus avisos no crece. `ver`
 * la mira sin borrarla; `leer` la borra.
 */
function marca(accion: 'poner' | 'ver' | 'leer'): boolean {
  try {
    if (accion === 'poner') {
      sessionStorage.setItem(DESDE_CAMPANA, '1');
      return true;
    }
    const hay = sessionStorage.getItem(DESDE_CAMPANA) === '1';
    if (hay && accion === 'leer') sessionStorage.removeItem(DESDE_CAMPANA);
    return hay;
  } catch {
    return false;
  }
}

/**
 * Celular: si se llegó a Tus avisos tocando la campana (entonces crece desde la ✕, `.av-crece` del dibujo). Se decide
 * al montar, antes de pintar, y no cambia. Solo mira la marca: la borra `CerrarAvisos` en su efecto, después de
 * pintar, así que el doble montaje del modo estricto la encuentra las dos veces. Al hidratar (entrada directa o
 * recarga) siempre es `false`, igual que en el servidor: ahí no hubo campana, y si quedó una marca vieja no se
 * descuadra la hidratación ni crece tarde.
 */
export function useDesdeCampana(): boolean {
  const enCliente = useEnCliente();
  const [desde] = useState(() => enCliente && marca('ver'));
  return desde;
}

/** Celular: la campana de la cabecera lleva a Tus avisos (la bandeja crece desde ella). */
export function CampanaCel() {
  const { unread } = useAvisos();
  return (
    <Link href="/avisos" aria-label={nombre(unread)} onClick={() => marca('poner')} className={REDONDA}>
      <Bell aria-hidden className="size-5" strokeWidth={1.6} />
      {unread ? <Punto /> : null}
    </Link>
  );
}

/** La madre de Tus avisos en celular (D10): Cuenta. */
const CUENTA = { href: '/cuenta', nombre: 'Cuenta' };

/**
 * Celular, en Tus avisos: la ✕ en el lugar de la campana, con la misma regla que la de las páginas hijas (J1,
 * `useRegreso`): regresa a la pantalla de la app de donde venía y, si no la hay (llegó por correo o por un aviso del
 * celular, o recargó), a Cuenta (D10, 2026-12-08; antes Reservar), como dicen las migas de computadora. La marca de la
 * campana ya solo hace crecer la bandeja (`useDesdeCampana` la lee al montar): aquí se borra después de pintar, para
 * que no quede para la próxima vez. Con el doble efecto del modo estricto se borra dos veces, sin daño.
 */
export function CerrarAvisos() {
  const router = useRouter();
  const { pasos, desde } = useRegreso(CUENTA);
  // Deslizar para regresar (celular) hace lo mismo que la ✕.
  useSalidaDelGesto(() => (pasos ? volver(pasos, desde) : router.replace(CUENTA.href)));
  useEffect(() => {
    marca('leer');
  }, []);
  // La misma ✕ de las páginas hijas (D-32, punto 5, recomendación de Fable del 2026-12-06): blanca de 44 con la sombra
  // de tarjeta, en el lugar de la campana, y arena al pasar el cursor. Antes, la carbón de 40 del dibujo (`circ camp-x`),
  // que era el círculo por omisión y no una elección.
  return (
    <button
      type="button"
      aria-label="Cerrar tus avisos"
      onClick={(e) => {
        tocoLaX(e);
        if (pasos) volver(pasos, desde);
        else router.replace(CUENTA.href);
      }}
      className={cn(REDONDA, 'hover:bg-(--a-sand)')}
    >
      <X aria-hidden className="size-4" strokeWidth={2} />
    </button>
  );
}

/**
 * Computadora: al final del renglón del título; abre la bandeja sin cambiar de página (`campB` y `panelAv` del diseño,
 * `.av-panel.de-fila`). Se cierra con la ✕, con Escape (el foco vuelve a la campana), al tocar fuera y cuando el foco sale
 * de la campana y su panel (con Tab; A10 del C8).
 *
 * `pagina`: en Tus avisos, la lista que enseña la página. Abrirla los dejó vistos y el servidor ya dice 0, pero mientras
 * la página enseñe «Nuevos» la campana conserva su punto (`avpc-a` del dibujo) y su panel enseña la misma lista. Al salir
 * de la página, esta campana se va con ella y la de la otra página dice lo del servidor. Si llega un aviso estando ahí
 * (`unread`), manda el servidor: la página vuelve a pedir su bandeja (y deja `pagina` en `null` mientras) y el panel,
 * si se abre antes, pide la suya.
 */
export function CampanaPc({ className, pagina }: { className?: string; pagina?: BandejaVista | null }) {
  const { unread } = useAvisos();
  const [abierta, setAbierta] = useState(false);
  const [nuevos, setNuevos] = useState(0);
  const [sinSesion, setSinSesion] = useState(false);
  const deLaPagina = pagina && pagina.nuevos > 0 && unread === 0 ? pagina : undefined;
  const cerrada = deLaPagina ? deLaPagina.nuevos : unread;
  // Cerrada, el número de la campana; abierta, el del panel (arranca con el de la campana y toma el de la respuesta).
  const n = abierta ? nuevos : cerrada;
  const panelId = useId();
  const caja = useRef<HTMLDivElement>(null);
  const boton = useRef<HTMLButtonElement>(null);
  const titulo = useRef<HTMLHeadingElement>(null);

  // Al abrir, el foco va al título del panel: el lector dice dónde está y Tab sigue por la bandeja.
  useEffect(() => {
    if (abierta) titulo.current?.focus();
  }, [abierta]);

  useEffect(() => {
    if (!abierta) return;
    const fuera = (e: PointerEvent) => {
      if (!caja.current?.contains(e.target as Node)) setAbierta(false);
    };
    const tecla = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setAbierta(false);
        boton.current?.focus();
      }
    };
    document.addEventListener('pointerdown', fuera);
    document.addEventListener('keydown', tecla);
    return () => {
      document.removeEventListener('pointerdown', fuera);
      document.removeEventListener('keydown', tecla);
    };
  }, [abierta]);

  return (
    <div
      ref={caja}
      // Con Tab, al pasar a algo de fuera se cierra. Sin a dónde (`relatedTarget` vacío: otra ventana, o se quitó lo que
      // tenía el foco al cargar la bandeja), sigue abierta.
      onBlur={(e) => {
        const a = e.relatedTarget;
        if (abierta && a && !e.currentTarget.contains(a)) setAbierta(false);
      }}
      className={cn('relative hidden lg:block', className)}
    >
      <button
        ref={boton}
        type="button"
        aria-label={nombre(n)}
        aria-expanded={abierta}
        aria-controls={abierta ? panelId : undefined}
        onClick={() => {
          // El punto y el nombre siguen con el número de la campana desde el primer momento y luego toman el de la respuesta.
          if (!abierta) {
            setNuevos(cerrada);
            setSinSesion(false);
          }
          setAbierta((a) => !a);
        }}
        className={cn(REDONDA, abierta ? 'bg-ink text-background' : 'hover:bg-(--a-sand)')}
      >
        <Bell aria-hidden className="size-5" strokeWidth={1.6} />
        {/* Abierta, el punto y el nombre siguen mientras el panel tenga «Nuevos» (`campB` con `.on`); al cerrarla ya no hay nuevos. */}
        {n ? <Punto /> : null}
      </button>
      {abierta ? (
        <section
          id={panelId}
          role="dialog"
          aria-label="Tus avisos"
          // Tocar un aviso o una liga de adentro cierra el panel: si lleva a la página donde ya está, igual se nota.
          onClick={(e) => {
            if ((e.target as Element).closest('a')) setAbierta(false);
          }}
          className="a-campana-crece absolute top-[calc(100%+12px)] right-0 z-30 flex max-h-[calc(100dvh/var(--gz,1)-150px)] w-[400px] flex-col overflow-hidden rounded-[24px] bg-(--a-card) text-left shadow-[0_24px_80px_rgb(44_44_44/0.22),0_0_0_1px_rgb(44_44_44/0.06)]"
        >
          {/* `.avp-c`: «Tus avisos» (`t3`, 20 px) y la ✕ (`.circ.s`: carbón de 36 px). */}
          <div className="flex items-start justify-between gap-3 px-5 pt-5 pb-1">
            <div className="flex flex-col gap-0.5">
              <h2 ref={titulo} tabIndex={-1} className="font-heading text-xl leading-6 outline-none">
                Tus avisos
              </h2>
            </div>
            <button
              type="button"
              aria-label="Cerrar tus avisos"
              onClick={() => {
                setAbierta(false);
                boton.current?.focus();
              }}
              className="grid size-9 shrink-0 place-items-center rounded-full bg-ink text-background transition-colors duration-300 hover:bg-em-photo focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink active:bg-em-photo motion-reduce:transition-none"
            >
              <X aria-hidden className="size-4" />
            </button>
          </div>
          {/* `.avp-l`: 20 px a los lados y 4 abajo; se desliza si no cabe. */}
          <div className={cn('flex min-h-0 flex-col overflow-y-auto px-5', sinSesion ? 'pb-4' : 'pb-1')}>
            <Bandeja marcar corto onNuevos={setNuevos} onSinSesion={setSinSesion} inicial={deLaPagina} />
          </div>
          {/* `.avp-p`: la línea fina y la liga con la campana de 18 px. Con la sesión cerrada no va: sin entrar no sirve (D-63). */}
          {sinSesion ? null : (
            <div className="border-t border-(--a-hair) px-5 pt-1 pb-2">
              <Link href="/cuenta/avisos" className={cn(aTextLink, '[&_svg]:size-[18px]')}>
                <Bell aria-hidden strokeWidth={1.5} />
                <span>Elegir qué me avisan</span>
              </Link>
            </div>
          )}
        </section>
      ) : null}
    </div>
  );
}
