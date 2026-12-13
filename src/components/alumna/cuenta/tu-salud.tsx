'use client';

import { Check, Info } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { saveHealthAction } from '@/app/alumna/_acciones/salud';
import { AButton } from '@/components/alumna/button';
import { AButtonError, ASinInternet } from '@/components/alumna/button-error';
import { ConoceteForm, type ConoceteData } from '@/components/alumna/conocete-form';
import { ATextLink } from '@/components/alumna/text-link';
import { ALUMNA_NETWORK_ERROR } from '@/lib/alumna/auth-messages';
import { SALUD_TEXTOS, type SaludVista } from '@/lib/alumna/mis-datos';
import { isDesktop, prefersReducedMotion } from '@/lib/breakpoints';
import { GENERIC_ERROR } from '@/lib/messages';
import { cn } from '@/lib/utils';

type Props = {
  salud: SaludVista;
  /**
   * Solo en la ventana de computadora: el pie («Guardar» y «Borrar mis datos de salud») va con `sticky` y se queda
   * pegado abajo si no cabe todo (`.ln.pc .hoja>.pie`). En la página de celular el pie va en su lugar, sin `sticky`.
   */
  enVentana?: boolean;
  /** El aire del formulario en la ventana (`.f2-sv .f2-sf`). */
  cuerpoClassName?: string;
  /**
   * La tarjeta blanca de la página de celular y tableta (`.f2-sft`): lleva la fecha, las preguntas y el contacto; la casilla
   * y su aviso van fuera, debajo, a 16 como los demás bloques de la página (usuario, 2026-12-12).
   */
  tarjetaClassName?: string;
  onGuardada: () => void;
  onBorrar: () => void;
};

/** `.f2-pe`: 14 px en gris, el ícono de 16 y 8 px entre los dos. */
const FECHA = 'flex items-center gap-2 text-sm leading-[1.45] text-(--a-txt2)';

/**
 * Tu salud (pantalla C, `saludForm`): la fecha del permiso o la del borrado, los campos de Conócete con lo guardado
 * y la casilla sin marcar, «Guardar» y, si tiene datos con permiso, «Borrar mis datos de salud». Nada de lo escrito
 * va a la consola (src/lib/alumna/health.ts).
 */
// Lo menos que la ventana de computadora deja hasta la orilla de la pantalla, arriba y abajo, cuando crece.
const ORILLA_MIN = 12;

export function TuSaludForm({ salud, enVentana = false, cuerpoClassName, tarjetaClassName, onGuardada, onBorrar }: Props) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ field?: string; message: string; offline?: boolean } | null>(null);
  const pie = useRef<HTMLDivElement>(null);
  // Sube cada vez que tocó «Guardar» y el formulario dijo qué falta (lesión, embarazo o la casilla): sus avisos ya salieron.
  const [faltan, setFaltan] = useState(0);

  // La ventana de computadora llega a su tope (90 % del alto) con la lesión en «Sí», y la casilla con su liga quedaba a
  // medias bajo el pie fijo. Solo entonces la ventana usa más alto, lo justo para que al abrir se vea entera: sus márgenes
  // de arriba y abajo bajan (de 40 a unos 31 a 1280 × 800; de 38 a unos 15 a 1024 × 768). Lo que ya cabe no cambia y nada
  // de adentro se mueve (opción 1 del usuario, 2026-12-12). Siempre deja ORILLA_MIN arriba y abajo: en una pantalla más
  // baja que 768 rueda por dentro en vez de tocar la orilla (usuario, 2026-12-13).
  useLayoutEffect(() => {
    const abajoDe = pie.current;
    const ventana = enVentana ? abajoDe?.closest<HTMLElement>('[role="dialog"]') : null;
    if (!abajoDe || !ventana) return;
    const ajustar = () => {
      ventana.style.maxHeight = '';
      if (!isDesktop()) return;
      const texto = ventana.querySelector('#tu-salud-permiso')?.parentElement?.querySelector('label:not([aria-hidden])');
      if (!texto) return;
      const renglones = document.createRange();
      renglones.selectNodeContents(texto);
      // Como si no hubiera rodado: el pie va pegado abajo y el texto sube con lo que rueda.
      const fondo = Math.max(...[...renglones.getClientRects()].map((q) => q.bottom)) + ventana.scrollTop;
      const falta = Math.ceil(fondo - abajoDe.getBoundingClientRect().top);
      const alto = ventana.getBoundingClientRect().height;
      if (falta > 0) ventana.style.maxHeight = `${Math.min(Math.max(window.innerHeight - 2 * ORILLA_MIN, alto), alto + falta)}px`;
    };
    ajustar();
    window.addEventListener('resize', ajustar);
    return () => {
      window.removeEventListener('resize', ajustar);
      ventana.style.maxHeight = '';
    };
  }, [enVentana]);

  // C1 (comparación del 2f): el error de un campo (sobre todo el de la casilla, el último) puede salir debajo del pie
  // fijo de la ventana. Cada vez que sale uno, se baja hasta que se ve entero sobre el pie, con 16 px de aire; en la
  // página de celular, sobre la barra de abajo (--a-bottom). Si ya se ve, no se mueve nada (`nearest`). Con varios
  // avisos a la vez, hasta el primero.
  // En la ventana, hasta el último aviso (el de la casilla) mientras el primero no se salga por arriba: con la ventana a su
  // tope (1024 × 768), el de la casilla quedaba a 6 px de «Guardar», con el pie encima; así queda a 16 del pie y a 28 del
  // botón, el aire que trae cuando todo cabe.
  useEffect(() => {
    if ((!error?.field && faltan === 0) || !pie.current) return;
    const avisos = [...(pie.current.parentElement?.querySelectorAll<HTMLElement>('form#tu-salud [role="alert"]') ?? [])];
    const aviso = avisos[0];
    if (!aviso) return;
    const quieto = prefersReducedMotion();
    const ventana = enVentana ? pie.current.closest<HTMLElement>('[role="dialog"]') : null;
    if (ventana) {
      // Lo que se ve de la ventana: de su orilla de arriba al pie, que va con `sticky` y tapa lo de abajo.
      const arriba = ventana.getBoundingClientRect().top + ventana.clientTop + 16;
      const abajo = pie.current.getBoundingClientRect().top - 16;
      const falta = avisos[avisos.length - 1].getBoundingClientRect().bottom - abajo;
      const cabe = aviso.getBoundingClientRect().top - arriba;
      const baja = Math.min(falta, cabe);
      if (baja > 0) ventana.scrollBy({ top: baja, behavior: quieto ? 'auto' : 'smooth' });
      return;
    }
    aviso.style.scrollMarginBottom = 'calc(var(--a-bottom) + 16px)';
    aviso.scrollIntoView({ block: 'nearest', behavior: quieto ? 'auto' : 'smooth' });
  }, [error, faltan, enVentana]);

  async function guardar(data: ConoceteData) {
    // Sin la casilla no llega aquí: el formulario la revisa antes y lo dice junto a ella (el servidor también la pide).
    if (busy) return;
    setBusy(true);
    setError(null);
    const result = await saveHealthAction(data).catch(() => null);
    setBusy(false);
    if (!result) return setError({ message: ALUMNA_NETWORK_ERROR, offline: true });
    // Sin campo: el error genérico del servidor pasa a «No pudimos guardar…» (el texto del dibujo); los demás (la
    // sesión se cerró, la cuenta no está…) se dicen tal cual, para que no lo intente otra vez sin remedio (M4).
    if (!result.ok) return setError(result.field ? { field: result.field, message: result.message } : { message: result.message === GENERIC_ERROR ? SALUD_TEXTOS.noGuardo : result.message });
    onGuardada();
  }

  // Solo los errores de un campo van al formulario; los demás, bajo «Guardar».
  const deCampo = error?.field ? { field: error.field, message: error.message } : null;
  const delBoton = error && !error.field ? error : null;
  const fecha = salud.permisoEl ? (
    <p className={FECHA}>
      <Check aria-hidden className="size-4 shrink-0" />
      <span>Nos diste tu permiso el {salud.permisoEl}.</span>
    </p>
  ) : salud.borradoEl ? (
    <p className={FECHA}>
      <Info aria-hidden className="size-4 shrink-0" />
      <span>Borraste tus datos de salud el {salud.borradoEl}. Si quieres, cuéntanos de nuevo.</span>
    </p>
  ) : null;
  const formulario = (
    <ConoceteForm
      formId="tu-salud"
      initial={salud.health}
      error={deCampo}
      consentText={salud.consentText}
      onFaltan={() => {
        setError(null);
        setFaltan((n) => n + 1);
      }}
      onSubmit={guardar}
      // Con tarjeta, la fecha va dentro de ella y la casilla a 16 bajo ella; sin tarjeta, 18 entre todo.
      arriba={tarjetaClassName ? fecha : undefined}
      marcoClassName={tarjetaClassName ? cn('flex flex-col gap-[18px]', tarjetaClassName) : undefined}
      className={tarjetaClassName ? 'gap-4' : 'gap-[18px]'}
    />
  );
  return (
    <>
      {/* `.f2-sf`: 18 px entre piezas (también entre las preguntas de Conócete). */}
      {tarjetaClassName ? (
        formulario
      ) : (
        <div className={cn('flex flex-col gap-[18px]', cuerpoClassName)}>
          {fecha}
          {formulario}
        </div>
      )}
      {/* El pie: 8 px entre piezas y el aviso del botón a 16 (10d), en los dos anchos (`.f2-spie` en la página de celular,
          `.pie` en la ventana). Solo con `enVentana` va con `sticky`: se queda abajo mientras se desplaza lo demás, con
          el degradado de `.hoja>.pie` (12 px de transparente a marfil). En la página va en su lugar. */}
      <div
        ref={pie}
        className={cn(
          'flex flex-col gap-2',
          enVentana && 'sticky -bottom-7 -mb-7 bg-[linear-gradient(180deg,transparent,var(--color-background)_12px)] pt-3 pb-7 max-[600px]:-bottom-6 max-[600px]:-mb-6 max-[600px]:pb-6',
        )}
      >
        <AButton type="submit" form="tu-salud" block loading={busy} failed={!!delBoton} aria-describedby={delBoton ? 'salud-falla' : undefined}>
          {busy ? 'Guardando…' : 'Guardar'}
        </AButton>
        {delBoton?.offline ? <ASinInternet id="salud-falla" /> : delBoton ? <AButtonError id="salud-falla">{delBoton.message}</AButtonError> : null}
        {salud.permisoEl ? (
          // `.f2-bb`: al centro, 8 px más abajo. Con el aviso de un error encima, ese aire ya lo da su margen (16 en total).
          <div className={cn('flex justify-center', !delBoton && 'pt-2')}>
            <ATextLink onClick={onBorrar} disabled={busy}>
              Borrar mis datos de salud
            </ATextLink>
          </div>
        ) : null}
      </div>
    </>
  );
}
