'use client';

import { Dialog } from '@base-ui/react/dialog';
import { Check, Info } from 'lucide-react';
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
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
import { zoomDe } from '@/lib/zoom';

type Props = {
  salud: SaludVista;
  /**
   * La ventana de computadora (bloque 14, F1, `.p14f-win`): tres piezas en columna. La cabeza (`cabeza`) no rueda; lo de en
   * medio (`lead`, la fecha y las preguntas) es lo único que rueda; el pie («Guardar» y «Borrar mis datos de salud») no
   * rueda. La ventana (`ASheet`) va sin aire propio y sin rodar entera. Sin esto, la página de celular y tableta.
   */
  enVentana?: boolean;
  /** Solo en la ventana: la cabeza («Mis datos», «Tu salud» y la ✕), su `ASheetHeader`. */
  cabeza?: ReactNode;
  /** Solo en la ventana: el renglón de apoyo, que rueda con las preguntas (bloque 14, F, pregunta 1). */
  lead?: string;
  /** El aire del formulario en la ventana (`.f2-sv .f2-sf`). */
  cuerpoClassName?: string;
  /**
   * La tarjeta blanca de la página de celular y tableta (`.f2-sft`): lleva la fecha y las preguntas; la casilla
   * y su aviso van fuera, debajo, a 16 como los demás bloques de la página (usuario, 2026-12-12).
   */
  tarjetaClassName?: string;
  onGuardada: () => void;
  onBorrar: () => void;
};

/** `.f2-pe`: 14 px en gris, el ícono de 16 y 8 px entre los dos. */
const FECHA = 'flex items-center gap-2 text-sm leading-[1.45] text-(--a-txt2)';

// Lo menos que la ventana de computadora deja hasta la orilla de la pantalla, arriba y abajo, cuando crece.
const ORILLA_MIN = 12;
/** El aviso de la casilla (`AConsent` con el id del formulario). */
const AVISO_CASILLA = 'tu-salud-permiso-error';

/**
 * La ventana, por piezas (`.p14f-cz`, `.p14f-cu` y `.p14f-pie` de p14-f.css). Con `--spacing` en 4 px los espacios no crecen
 * con la letra del aparato; solo crecen los textos (F2, letra al 150 %: la ✕, los íconos, el alto de los campos y el de
 * «No / Sí» se quedan). Los textos que la app pone en px aquí van en rem, con el mismo tamaño a la letra normal.
 */
const VENTANA = {
  /** `padding:32px 36px 8px`; la línea fina de abajo, de orilla a orilla, solo con lo de en medio rodado (150 ms). */
  cabeza:
    'lg:relative lg:z-[1] lg:shrink-0 lg:px-9 lg:pt-8 lg:pb-2 lg:[&_h2]:text-[1.75rem] lg:after:pointer-events-none lg:after:absolute lg:after:inset-x-0 lg:after:bottom-0 lg:after:h-px lg:after:bg-(--a-hair) lg:after:opacity-0 lg:after:transition-opacity lg:after:duration-150 motion-reduce:lg:after:transition-none',
  /** `padding:0 36px 28px`, rueda sin barra a la vista y sin pasarle el rodar a la página. */
  medio: cn(
    'lg:relative lg:min-h-0 lg:flex-[1_1_auto] lg:overflow-y-auto lg:overscroll-contain lg:px-9 lg:pb-7 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden',
    // Las preguntas (17) y los letreros de los campos (renglón de 1.5).
    'lg:[&_#tu-salud-embarazo]:text-[1.0625rem] lg:[&_#tu-salud-lesion]:text-[1.0625rem] lg:[&_label]:leading-normal',
  ),
  /**
   * `padding:12px 36px 28px`, 12 px encima de lo que rueda, que se desvanece al llegar a «Guardar». Si la pantalla se angosta
   * con la ventana abierta (tableta), la ventana rueda entera y el pie se queda pegado abajo, como antes.
   */
  // «Guardar» con renglón de 1.5 (21 a la letra normal, como siempre): con la letra al 150 % crece con su texto (F2).
  pie: 'bg-[linear-gradient(180deg,transparent,var(--color-background)_12px)] pt-3 lg:[&_button]:leading-normal lg:relative lg:z-[1] lg:-mt-3 lg:shrink-0 lg:px-9 lg:pb-7 max-lg:sticky max-lg:-bottom-7 max-lg:-mb-7 max-lg:pb-7',
} as const;

/** Cuánto baja `el` desde la orilla de arriba del contenido de `raiz`, sin contar lo rodado (`p14fY` del dibujo). */
function yDentro(el: HTMLElement, raiz: HTMLElement): number {
  let y = 0;
  let n: Element | null = el;
  while (n instanceof HTMLElement && n !== raiz) {
    y += n.offsetTop;
    n = n.offsetParent;
  }
  return y;
}

/** Rueda `el` hasta `a` en 200 ms con salida suave (`1 - (1 - t)³`, `p14fVa` del dibujo); quieto, de golpe. */
function rodar(el: Element, a: number, quieto: boolean) {
  const de = el.scrollTop;
  if (quieto || Math.abs(a - de) < 1) {
    el.scrollTop = a;
    return;
  }
  let t0: number | null = null;
  const paso = (t: number) => {
    t0 ??= t;
    const k = Math.min(1, (t - t0) / 200);
    el.scrollTop = de + (a - de) * (1 - (1 - k) ** 3);
    if (k < 1 && el.isConnected) requestAnimationFrame(paso);
  };
  requestAnimationFrame(paso);
}

/** El aviso se mece una vez: ±4 px en 240 ms (`p14f-mece`). */
function mecer(aviso: HTMLElement) {
  aviso.animate([{ transform: 'none' }, { transform: 'translateX(-4px)', offset: 0.25 }, { transform: 'translateX(4px)', offset: 0.75 }, { transform: 'none' }], {
    duration: 240,
    easing: 'ease-in-out',
  });
}

/**
 * La ventana crece en 160 ms con la curva del botón (`--e-out`, la `--cv` del dibujo) del alto que tenía al tocar «Guardar»
 * al nuevo; crece hacia arriba y hacia abajo por igual (va al centro). Quieto, de golpe. Solo al crecer. Mientras crece,
 * `creciendo` queda en `true` y al terminar se llama `listo`.
 */
function crecer(ventana: HTMLElement, de: number | null, quieto: boolean, creciendo: { current: boolean }, listo: () => void) {
  const a = ventana.offsetHeight;
  // Otro «Guardar» mientras crece: sigue la que ya va (su alto de antes sería uno a medio camino).
  if (quieto || creciendo.current || de === null || de >= a) return;
  creciendo.current = true;
  ventana.style.height = `${de}px`;
  void ventana.offsetHeight;
  ventana.style.transition = 'height 160ms var(--e-out)';
  ventana.style.height = `${a}px`;
  const fin = () => {
    clearTimeout(reloj);
    ventana.removeEventListener('transitionend', alTerminar);
    ventana.style.transition = '';
    ventana.style.height = '';
    creciendo.current = false;
    listo();
  };
  const alTerminar = (e: TransitionEvent) => {
    if (e.target === ventana && e.propertyName === 'height') fin();
  };
  ventana.addEventListener('transitionend', alTerminar);
  const reloj = setTimeout(fin, 300);
}

/**
 * Dónde empieza la barra de abajo de la app cuando está a la vista: en celular se esconde al bajar (con `translate` en %, que
 * no se puede leer en px) y regresa al subir; se cuenta siempre donde queda a la vista. Sin barra, la orilla de la pantalla.
 */
function topeDeLaBarra(): number {
  const barra = document.querySelector<HTMLElement>('[data-alumna-dock]');
  // Va `fixed` (su `offsetParent` siempre es nulo): se ve si no está escondida con `display` (en computadora no hay barra).
  if (!barra || getComputedStyle(barra).display === 'none') return window.innerHeight;
  return Math.min(window.innerHeight, window.innerHeight - barra.offsetHeight - (parseFloat(getComputedStyle(barra).bottom) || 0));
}

/**
 * Tu salud (pantalla C, `saludForm`): la fecha del permiso o la del borrado, los campos de Conócete con lo guardado
 * y la casilla sin marcar, «Guardar» y, si tiene datos con permiso, «Borrar mis datos de salud». Nada de lo escrito
 * va a la consola (src/lib/alumna/health.ts).
 */
export function TuSaludForm({ salud, enVentana = false, cabeza, lead, cuerpoClassName, tarjetaClassName, onGuardada, onBorrar }: Props) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ field?: string; message: string; offline?: boolean } | null>(null);
  const pie = useRef<HTMLDivElement>(null);
  const medio = useRef<HTMLDivElement>(null);
  const cuerpo = useRef<HTMLDivElement>(null);
  // Sube cada vez que tocó «Guardar» y el formulario dijo qué falta (lesión, embarazo o la casilla): sus avisos ya salieron.
  const [faltan, setFaltan] = useState(0);
  // Lo de en medio de la ventana ya rodó: la cabeza lleva su línea fina abajo.
  const [rodada, setRodada] = useState(false);
  // El alto de la ventana al tocar «Guardar», antes de que salga el aviso: de ahí crece (F1, 160 ms).
  const altoAntes = useRef<number | null>(null);
  // Mientras la ventana crece no se vuelve a medir su alto (la medida lo cortaría a medio camino).
  const creciendo = useRef(false);

  const laVentana = () => (enVentana ? (medio.current?.closest<HTMLElement>('[role="dialog"]') ?? null) : null);

  // El alto de la ventana de computadora (4c, 12 y 13 de diciembre; bloque 14, F1): mide lo que su contenido hasta 90 % del
  // alto de la pantalla; si la casilla, o su aviso cuando lo hay, no cabe entera sobre el pie, crece solo lo que falte (queda
  // 2 px arriba del pie), hasta dejar ORILLA_MIN arriba y abajo. Lo demás rueda en lo de en medio (`p14fAlto` del dibujo).
  const ajustar = () => {
    const ventana = laVentana();
    if (!ventana || !pie.current || creciendo.current) return;
    ventana.style.maxHeight = '';
    if (!isDesktop()) return;
    ventana.style.maxHeight = 'none';
    const natural = ventana.offsetHeight;
    ventana.style.maxHeight = '';
    // Todo en px de la ventana, sin su zoom (monitor grande, crítica 1, PC3): `offsetHeight`, `scrollTop` y el `maxHeight` que
    // se escribe van sin él; el alto de la pantalla y lo de `getBoundingClientRect` se dividen entre él.
    const z = zoomDe(ventana);
    const alto = window.innerHeight / z;
    const h90 = Math.floor(alto * 0.9);
    if (natural <= h90) return;
    // Hasta dónde llega lo último que debe verse, contado desde arriba de la ventana como si nada hubiera rodado: el aviso de
    // la casilla si lo hay; si no, los renglones del texto de la casilla (con su liga), como lo midió la 4c.
    const arriba = ventana.getBoundingClientRect().top;
    const rodado = medio.current?.scrollTop ?? 0;
    const aviso = document.getElementById(AVISO_CASILLA);
    const texto = document.getElementById('tu-salud-permiso')?.parentElement?.querySelector('label:not([aria-hidden])');
    let fondo: number;
    if (aviso) fondo = aviso.getBoundingClientRect().bottom;
    else if (texto) {
      const renglones = document.createRange();
      renglones.selectNodeContents(texto);
      fondo = Math.max(...[...renglones.getClientRects()].map((q) => q.bottom));
    } else return;
    // El aviso, 2 px arriba del pie (`p14fAlto`); sin aviso, el texto de la casilla al ras del pie, con medio píxel, como lo
    // aprobó la 4c (el alto «no cambia», sección F).
    const falta = (fondo - arriba) / z + rodado + (aviso ? 2 : 0.5) + pie.current.offsetHeight;
    ventana.style.maxHeight = `${Math.min(alto - 2 * ORILLA_MIN, Math.max(h90, Math.min(natural, falta)))}px`;
  };

  useLayoutEffect(() => {
    if (!enVentana || !cuerpo.current) return;
    ajustar();
    // Lo de adentro cambia de alto (un aviso, la lesión en «Sí»): se vuelve a medir. También al cambiar la pantalla.
    const ro = new ResizeObserver(() => ajustar());
    ro.observe(cuerpo.current);
    window.addEventListener('resize', ajustar);
    const ventana = laVentana();
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', ajustar);
      if (ventana) ventana.style.maxHeight = '';
    };
    // `ajustar` lee solo refs: basta montarlo una vez por ventana.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enVentana]);

  // Tocó «Guardar» y algo falta (o el servidor dijo qué campo): se ven los avisos.
  useLayoutEffect(() => {
    if ((!error?.field && faltan === 0) || !pie.current) return;
    const avisos = [...(pie.current.parentElement?.querySelectorAll<HTMLElement>('form#tu-salud [role="alert"]') ?? [])];
    const aviso = avisos[0];
    if (!aviso) return;
    const quieto = prefersReducedMotion();
    const ventana = laVentana();
    const deGuardar = faltan > 0 && altoAntes.current !== null;
    const antes = altoAntes.current;
    altoAntes.current = null;
    // Solo falta la casilla (bloque 14, F): el aviso se mece una vez y la ventana o la página se mueven lo mínimo.
    const soloCasilla = deGuardar && avisos.length === 1 && aviso.id === AVISO_CASILLA;

    if (ventana && medio.current) {
      const enMedio = medio.current;
      if (soloCasilla) {
        // La ventana crece si puede (hasta 12 px de la orilla) y, si el aviso no queda entero sobre el pie, lo de en medio rueda
        // hasta el final (la casilla es lo último) en 200 ms, a la vez que crece. Se mide ya con el alto nuevo.
        ajustar();
        const lim = enMedio.clientHeight - 14;
        const fondo = yDentro(aviso, enMedio) + aviso.offsetHeight - enMedio.scrollTop;
        if (fondo > lim + 0.5) rodar(enMedio, enMedio.scrollHeight - enMedio.clientHeight, quieto);
        crecer(ventana, antes, quieto, creciendo, ajustar);
        if (!quieto) mecer(aviso);
        return;
      }
      // C1 (comparación del 2f), con varios avisos o el de un campo del servidor: lo de en medio baja hasta que el último se
      // ve entero sobre el pie, con 16 px de aire, mientras el primero no se salga por arriba.
      // Se mide en px de pantalla (los 16 de aire, con el zoom del monitor grande) y se rueda en px sin él (crítica 1, PC3).
      const z = zoomDe(enMedio);
      const arriba = enMedio.getBoundingClientRect().top + 16 * z;
      const abajo = pie.current.getBoundingClientRect().top - 16 * z;
      const falta = avisos[avisos.length - 1].getBoundingClientRect().bottom - abajo;
      const cabe = aviso.getBoundingClientRect().top - arriba;
      const baja = Math.min(falta, cabe) / z;
      if (baja > 0) enMedio.scrollBy({ top: baja, behavior: quieto ? 'auto' : 'smooth' });
      return;
    }

    if (soloCasilla) {
      // La página de celular y tableta (bloque 14, F3): si el aviso queda entero y a 16 px o más de la barra de abajo, no se
      // mueve; si no, rueda solo lo que falte, en 200 ms. Ya no se lleva el aviso al centro.
      const falta = aviso.getBoundingClientRect().bottom - (topeDeLaBarra() - 16);
      const pagina = document.scrollingElement;
      if (falta > 0 && pagina) rodar(pagina, pagina.scrollTop + Math.ceil(falta), quieto);
      if (!quieto) mecer(aviso);
      return;
    }
    // Con varios avisos, hasta el primero, sobre la barra de abajo (--a-bottom). Si ya se ve, no se mueve nada.
    aviso.style.scrollMarginBottom = 'calc(var(--a-bottom) + 16px)';
    aviso.scrollIntoView({ block: 'nearest', behavior: quieto ? 'auto' : 'smooth' });
    // `laVentana` y `ajustar` leen refs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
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
      focoSinRodar
      onFaltan={() => {
        setError(null);
        altoAntes.current = laVentana()?.offsetHeight ?? 0;
        setFaltan((n) => n + 1);
      }}
      onSubmit={guardar}
      // Con tarjeta, la fecha va dentro de ella y la casilla a 16 bajo ella; sin tarjeta, 18 entre todo.
      arriba={tarjetaClassName ? fecha : undefined}
      marcoClassName={tarjetaClassName ? cn('flex flex-col gap-[18px]', tarjetaClassName) : undefined}
      className={tarjetaClassName ? 'gap-4' : 'gap-[18px]'}
    />
  );
  // El pie: 8 px entre piezas y el aviso del botón a 16 (10d), en los dos anchos (`.f2-spie` en la página de celular, `.pie`
  // en la ventana). En la ventana no rueda y lo de en medio se desvanece al llegar a él; en la página va en su lugar.
  const elPie = (
    <div ref={pie} className={cn('flex flex-col gap-2', enVentana && VENTANA.pie)}>
      <AButton type="submit" form="tu-salud" block loading={busy} failed={!!delBoton} aria-describedby={delBoton ? 'salud-falla' : undefined}>
        {busy ? 'Guardando…' : 'Guardar'}
      </AButton>
      {delBoton?.offline ? <ASinInternet id="salud-falla" /> : delBoton ? <AButtonError id="salud-falla">{delBoton.message}</AButtonError> : null}
      {salud.permisoEl ? (
        // `.f2-bb`: al centro, 8 px más abajo. Con el aviso de un error encima, ese aire ya lo da su margen (16 en total).
        <div className={cn('flex justify-center', !delBoton && 'pt-2')}>
          <ATextLink onClick={onBorrar} disabled={busy} className={enVentana ? 'lg:text-[0.875rem]' : undefined}>
            Borrar mis datos de salud
          </ATextLink>
        </div>
      ) : null}
    </div>
  );

  if (enVentana) {
    return (
      <>
        <div className={cn(VENTANA.cabeza, rodada && 'lg:after:opacity-100')}>{cabeza}</div>
        <div ref={medio} className={VENTANA.medio} onScroll={(e) => setRodada(e.currentTarget.scrollTop > 0)}>
          {lead ? <Dialog.Description className="text-(length:--a-l-txt) leading-normal text-(--a-txt2) lg:text-[1.0625rem]">{lead}</Dialog.Description> : null}
          {/* `.f2-sf`: 18 px entre piezas (también entre las preguntas de Conócete); 16 bajo el renglón de apoyo. */}
          <div ref={cuerpo} className={cn('flex flex-col gap-[18px]', lead && 'mt-4', cuerpoClassName)}>
            {fecha}
            {formulario}
          </div>
        </div>
        {elPie}
      </>
    );
  }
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
      {elPie}
    </>
  );
}
