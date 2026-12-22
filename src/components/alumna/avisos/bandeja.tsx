'use client';

import { Bell, Calendar, Check, Clock, CloudOff, CreditCard, Info, Layers2, Snowflake, Star, Ticket, type LucideIcon } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useId, useRef, useState } from 'react';
import { abrirAvisosAction } from '@/app/alumna/_acciones/avisos';
import { useAvisos } from '@/components/alumna/avisos/avisos-contexto';
import { LigaDelAviso } from '@/components/alumna/avisos/liga-del-aviso';
import { setBadge } from '@/components/alumna/avisos/push-cliente';
import { AButton, aButton } from '@/components/alumna/button';
import { ET } from '@/components/alumna/et';
import type { ActionResult } from '@/lib/action-result';
import type { BandejaItem, BandejaVista } from '@/lib/avisos/bandeja';
import { cuandoLlego, iconoDe, quedaParaTomarlo, type IconoAviso } from '@/lib/avisos/bandeja-vista';
import { SESSION_CLOSED } from '@/lib/messages';
import { cn } from '@/lib/utils';

const ICONO: Record<IconoAviso, LucideIcon> = {
  reloj: Clock,
  boleto: Ticket,
  cal: Calendar,
  check: Check,
  copo: Snowflake,
  capas: Layers2,
  estrella: Star,
  campana: Bell,
  tarjeta: CreditCard,
  info: Info,
};

type Estado = { fase: 'cargando'; lento: boolean } | { fase: 'error' } | { fase: 'sin-sesion' } | { fase: 'lista'; items: BandejaItem[]; nuevos: number };

/** El texto chico gris de la línea (`.ch.p`: 14 px, alto 1.45). */
const CH = 'text-sm leading-[1.45] text-(--a-txt2)';

/** El círculo de 56 px con su ícono, de «ninguno» y del error (`.e-ico`). */
function Circulo({ icono: Icono }: { icono: LucideIcon }) {
  return (
    <span aria-hidden className="grid size-14 place-items-center rounded-full shadow-[inset_0_0_0_1px_rgb(44_44_44/0.3)]">
      <Icono className="size-6" strokeWidth={1.6} />
    </span>
  );
}

/**
 * La bandeja. `marcar`: quien la ve la deja vista (el número de la campana y del ícono bajan a 0); no hay «Marcar como leídos». `corto`: la de la campana.
 * La petición se guarda en un `ref`: en `next dev` React monta dos veces (modo estricto) y una segunda petición ya
 * llegaría vista, sin «Nuevos». Los `ref` sobreviven a ese doble montaje; «Reintentar» la reemplaza.
 * `onLista`: la lista que llegó (o `null` si no se pudo). `onSinSesion`: si la sesión se cerró (sin entrar, «Elegir qué me
 * avisan» no sirve: quien la contiene quita su liga). `inicial`: la que ya enseña la página (la campana dentro de Tus
 * avisos de computadora); con ella no se pide nada: el servidor ya los marcó y una lista nueva diría «Ya los viste»
 * debajo de una página que dice «Nuevos».
 */
export function Bandeja({
  marcar,
  corto = false,
  onNuevos,
  onLista,
  onSinSesion,
  inicial,
}: {
  marcar: boolean;
  corto?: boolean;
  onNuevos?: (n: number) => void;
  onLista?: (v: BandejaVista | null) => void;
  onSinSesion?: (sin: boolean) => void;
  inicial?: BandejaVista;
}) {
  const { setUnread } = useAvisos();
  const pathname = usePathname();
  const idBase = useId();
  // Solo la del primer momento: si la página cambia después, esta bandeja ya está abierta con lo que enseñaba.
  const [deLaPagina] = useState(inicial);
  const [estado, setEstado] = useState<Estado>(() => (deLaPagina ? { fase: 'lista', items: deLaPagina.items, nuevos: deLaPagina.nuevos } : { fase: 'cargando', lento: false }));
  const [now, setNow] = useState(() => new Date());
  const [intento, setIntento] = useState(0);
  const pedido = useRef<Promise<ActionResult<BandejaVista>> | null>(null);
  const avisar = useRef(onNuevos);
  const avisarLista = useRef(onLista);
  const avisarSesion = useRef(onSinSesion);
  useEffect(() => {
    avisar.current = onNuevos;
    avisarLista.current = onLista;
    avisarSesion.current = onSinSesion;
  });

  useEffect(() => {
    if (deLaPagina && intento === 0) {
      avisar.current?.(deLaPagina.nuevos);
      return;
    }
    let vivo = true;
    pedido.current ??= abrirAvisosAction({ marcar });
    const lento = setTimeout(() => {
      if (vivo) setEstado((e) => (e.fase === 'cargando' ? { fase: 'cargando', lento: true } : e));
    }, 1_000);
    pedido.current
      .then((r) => {
        // El servidor ya los marcó: el número baja aunque el panel se haya cerrado antes de la respuesta (el proveedor
        // sigue montado).
        if (marcar && r.ok) {
          setUnread(0);
          setBadge(0);
        }
        if (!vivo) return;
        // Sin sesión, «Reintentar» no sirve: se dice que entre de nuevo. Sin la lista, la campana tampoco dice «N nuevos».
        if (!r.ok) {
          avisar.current?.(0);
          avisarLista.current?.(null);
          avisarSesion.current?.(r.message === SESSION_CLOSED);
          return setEstado({ fase: r.message === SESSION_CLOSED ? 'sin-sesion' : 'error' });
        }
        setNow(new Date());
        setEstado({ fase: 'lista', items: r.data.items, nuevos: r.data.nuevos });
        avisar.current?.(r.data.nuevos);
        avisarLista.current?.(r.data);
        avisarSesion.current?.(false);
      })
      .catch(() => {
        if (!vivo) return;
        avisar.current?.(0);
        avisarLista.current?.(null);
        setEstado({ fase: 'error' });
      })
      .finally(() => clearTimeout(lento));
    return () => {
      vivo = false;
      clearTimeout(lento);
    };
  }, [deLaPagina, intento, marcar, setUnread]);

  const reintentar = () => {
    pedido.current = null;
    setEstado({ fase: 'cargando', lento: false });
    setIntento((i) => i + 1);
  };

  // «Hace 5 min» se pone al día solo; con una oferta en pie, su reloj corre cada segundo.
  const conReloj = estado.fase === 'lista' && estado.items.some((i) => quedaParaTomarlo(i.ofertaHasta, now) !== null);
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), conReloj ? 1_000 : 30_000);
    return () => clearInterval(t);
  }, [conReloj]);

  if (estado.fase === 'cargando') {
    // Nada el primer segundo; después, el esqueleto (`.f2-avk`): en tarjeta en la página y suelto en la campana.
    if (!estado.lento) return <div aria-busy="true" className="min-h-16" />;
    return (
      <div role="status" className={cn('flex flex-col', corto ? 'px-1' : 'rounded-[24px] bg-(--a-card) px-4 py-1.5')}>
        {[0, 1, 2].map((i) => (
          <div key={i} aria-hidden className="flex min-h-16 items-center gap-3 py-2.5 not-first:border-t not-first:border-(--a-hair)">
            <i className="a-sk size-9 rounded-full" />
            <span className="flex min-w-0 flex-1 flex-col gap-2">
              <i className="a-sk h-3.5 rounded-full" style={{ width: [160, 190, 140][i] }} />
              <i className="a-sk h-2.5 rounded-full" style={{ width: [210, 170, 230][i] }} />
            </span>
          </div>
        ))}
        {/* Al final: así la primera fila es la primera hija y no lleva línea arriba. */}
        <span className="sr-only">Cargando tus avisos…</span>
      </div>
    );
  }

  if (estado.fase === 'sin-sesion') {
    return (
      <div role="alert" className={cn('flex flex-col items-center gap-2 text-center', corto ? 'px-2 py-6' : 'px-4 py-10')}>
        <Circulo icono={Bell} />
        <p className="font-medium">{SESSION_CLOSED}</p>
        {/* Al entrar, de regreso a donde estaba (como `entrar-flow.tsx`: en el horario, sin `volver`). */}
        <Link href={pathname === '/' ? '/entrar' : `/entrar?volver=${encodeURIComponent(pathname)}`} className={cn(aButton({ variant: 'outline', size: 'sm' }), 'mt-3')}>
          Entrar
        </Link>
      </div>
    );
  }

  if (estado.fase === 'error') {
    return (
      <div role="alert" className={cn('flex flex-col items-center gap-2 text-center', corto ? 'px-2 py-6' : 'px-4 py-10')}>
        {/* `sinred` del dibujo: la nube tachada. */}
        <Circulo icono={CloudOff} />
        <p className="font-medium">No pudimos cargar tus avisos.</p>
        <p className={CH}>Revisa tu internet y vuelve a intentar.</p>
        <AButton variant="outline" size="sm" className="mt-3" onClick={reintentar}>
          Reintentar
        </AButton>
      </div>
    );
  }

  const { items } = estado;
  if (items.length === 0) {
    return (
      <div className={cn('flex flex-col items-center gap-2 text-center', corto ? 'px-2 py-6' : 'px-4 py-10')}>
        <Circulo icono={Bell} />
        <p className="font-medium">Aquí llegan tus avisos.</p>
        <p className={CH}>Te avisamos de tus clases, de tu lugar en la lista de espera y de tu paquete.</p>
      </div>
    );
  }

  const nuevos = items.filter((i) => !i.read);
  const antes = items.filter((i) => i.read);
  // Página (`.av-col`): 10 px y la etiqueta con 4 de sangría y 6 arriba. Campana (`.avp-l`): 4 px y la etiqueta con 10 arriba.
  // A12 del C8: títulos de verdad. En la página, bajo el h1 «Tus avisos» (h2); en el panel de la campana, bajo su h2 (h3).
  // Se ven igual: `font-sans` quita la letra de títulos que `globals.css` le pone al h2.
  const T = corto ? 'h3' : 'h2';
  const lista = (clave: 'nuevos' | 'antes', titulo: string, grupo: BandejaItem[]) => (
    <section className={cn('flex flex-col', corto ? 'gap-1' : 'gap-2.5')} aria-labelledby={`${idBase}-${clave}`}>
      <T id={`${idBase}-${clave}`} className={cn(ET, 'font-sans', corto ? 'mt-2.5' : 'mt-1.5 pl-1')}>
        {titulo}
      </T>
      <ul className={cn('flex flex-col', !corto && 'rounded-[24px] bg-(--a-card) px-4 py-0.5 shadow-(--a-card-shadow)')}>
        {grupo.map((item) => (
          <Fila key={item.id} item={item} nuevo={!item.read} corto={corto} now={now} />
        ))}
      </ul>
    </section>
  );
  return (
    <div className={cn('flex flex-col', corto ? 'gap-1' : 'gap-2.5')}>
      {nuevos.length ? lista('nuevos', 'Nuevos', nuevos) : null}
      {antes.length ? lista('antes', nuevos.length ? 'Antes' : 'Ya los viste', antes) : null}
    </div>
  );
}

/** Un aviso (`avFila` con `iconF: 'punto'`): el ícono de línea con el punto si es nuevo, el texto y cuándo llegó. */
function Fila({ item, nuevo, corto, now }: { item: BandejaItem; nuevo: boolean; corto: boolean; now: Date }) {
  const Icono = ICONO[iconoDe(item.kind)];
  const queda = quedaParaTomarlo(item.ofertaHasta, now);
  return (
    <li className="border-t border-(--a-hair) first:border-t-0">
      <LigaDelAviso href={item.href} className="flex w-full items-start gap-3 py-3.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-ink">
        <span className="relative mt-px grid size-6 shrink-0 place-items-center">
          <Icono aria-hidden className="size-5" strokeWidth={1.6} />
          {nuevo ? <i aria-hidden className="absolute -top-[3px] -right-1 size-2 rounded-full bg-em shadow-[0_0_0_2px_var(--a-card)]" /> : null}
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <b className={cn('font-medium', nuevo && 'font-semibold')}>
            {nuevo ? <span className="sr-only">Nuevo: </span> : null}
            {item.title}
          </b>
          {item.body ? <span className={cn(CH, 'wrap-anywhere')}>{item.body}</span> : null}
          {queda ? (
            <span className="inline-flex items-center gap-[5px] text-sm leading-[1.45] font-medium text-em">
              <Clock aria-hidden className="size-3.5 shrink-0" strokeWidth={1.8} />
              {/* D-63: el reloj solo; el lector de pantalla dice la frase entera. */}
              <span role="timer" aria-label={queda.voz} className="font-semibold whitespace-nowrap tabular-nums">
                {queda.reloj}
              </span>
            </span>
          ) : null}
        </span>
        <span className="shrink-0 pt-[3px] text-xs leading-[1.45] whitespace-nowrap text-(--a-txt2)">{cuandoLlego(item.createdAt, now)}</span>
      </LigaDelAviso>
      {queda && !corto ? (
        <div className="pb-3.5 pl-9">
          {/* `btn pri xs`: 11 px arriba y abajo, 16 a los lados. */}
          <Link href={item.href} className={cn(aButton({ size: 'sm' }), 'px-4')}>
            Tomar mi lugar
          </Link>
        </div>
      ) : null}
    </li>
  );
}
