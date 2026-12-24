import { ChevronRight, Info, Layers2, ReceiptText } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { aButton } from '@/components/alumna/button';
import { ET } from '@/components/alumna/et';
import { TituloE } from '@/components/alumna/espera/piezas';
import { RECIBOS } from '@/lib/alumna/compra-textos';
import type { ReciboEnLista } from '@/lib/compra/recibos';
import { formatMXN } from '@/lib/formato-dinero';
import { cn } from '@/lib/utils';
import { FilaACompra } from './fila-a-compra';
import { fechaCorta } from './formato';

/*
 * P2 · Pagos y recibos (T5). Valores de `mas-3e-p.css` (parte p) y del renglón «Cobrado de más» de la parte r. Un solo
 * marcado para todos los anchos: en celular y tableta, el renglón de Tus movimientos (`.gp-r`: 36 | paquete y fecha |
 * total y cómo está | flecha); en computadora (`.gp-pc`, desde 1024), columnas de 820 (Paquete, Fecha, Cómo está, Total).
 * Cada estado sale solo de su clave (`estado`): nada se da por pagado o devuelto sin que lo digan las filas.
 */

/** `.tj`: blanca, radio 24, su sombra y su línea de 1 px transparente. */
const TJ = 'rounded-[24px] border border-transparent bg-(--a-card) shadow-(--a-card-shadow)';
/** La flecha (`.chev`): 16, gris; con el cursor encima se corre 2 px en 200 ms. */
const CHEV = 'size-4 text-(--a-txt2) transition-transform duration-200 group-hover:translate-x-0.5 motion-reduce:transition-none';
/** Al tocar, 70 % en 150 ms (`.gp-r:active`). */
const TOCA = 'group outline-none transition-opacity duration-150 active:opacity-70 focus-visible:ring-2 focus-visible:ring-ink motion-reduce:transition-none';
/**
 * `.gp-r` y, en computadora, `.ln.gp-pc .gp-r`. Celular: 36 | 1fr | auto | 16, 12 entre columnas y 6 entre renglones, 14
 * arriba y abajo. Computadora: 36 | 1fr | 1.4fr | 2.4fr | 76 | 16, 16 entre columnas, 16 arriba y abajo. Con renglón de
 * más, lo que no es «Cómo está» ocupa los dos renglones y «Cómo está» con su renglón quedan juntos al centro (`.gp-c3`);
 * sin él, todo va en uno (`DOS`): si ocupara dos, el vacío se llevaría la mitad del alto y «Cómo está» quedaría arriba.
 */
const COLS_PC = 'lg:grid-cols-[36px_minmax(0,1fr)_minmax(0,1.4fr)_minmax(0,2.4fr)_76px_16px] lg:gap-x-4';
const FILA = cn('grid w-full grid-cols-[36px_minmax(0,1fr)_auto_16px] items-center gap-x-3 gap-y-1.5 py-3.5 text-left lg:gap-y-0 lg:py-4', COLS_PC, TOCA);
/** `.cf-i` del renglón: 36, redondo, marfil. */
const ICONO = 'col-start-1 row-start-1 grid size-9 place-items-center rounded-full bg-background';
/** Computadora, con renglón de más: la pieza ocupa los dos renglones. */
const DOS = 'lg:row-span-2';
/** `.fu`: el paquete y lo que se lee primero. */
const FU = 'text-(length:--a-l-txt) leading-normal font-medium';
/** `.ch.p`: lo de abajo, 14 en gris. */
const CH = 'text-sm leading-[1.45] text-(--a-txt2)';

type Estado = { texto: string | null; vivo: boolean; extra: { texto: string; aviso: boolean } | null };

/** Lo cobrado de más ya se le devolvió entero: ya no se le promete (F1). */
const todoDevuelto = (r: ReciboEnLista) => r.devueltoCents > 0 && r.devueltoCents >= r.deMasCents;

/** Cómo está, en dos palabras, y su renglón de más (DIBUJO-p, puntos 1 a 3; DIBUJO-r, puntos 5 y 6; DIBUJO-u). */
function estadoDe(r: ReciboEnLista): Estado {
  const devuelto = r.devueltoCents > 0 ? { texto: RECIBOS.renglon.devuelto(r.devueltoCents), aviso: false } : null;
  switch (r.estado) {
    case 'en_espera':
      return { texto: RECIBOS.estado.en_espera, vivo: true, extra: devuelto ?? { texto: RECIBOS.renglon.enFila, aviso: false } };
    case 'vigente':
      // Sin número de clases (Ilimitado): «Sin límite», la palabra de Tu paquete (ELECCIONES-COMPRA, renglón 152).
      return { texto: r.quedanClases === null ? RECIBOS.estado.ilimitado : RECIBOS.estado.vigente(r.quedanClases), vivo: true, extra: devuelto };
    case 'terminado':
      return { texto: RECIBOS.estado.terminado, vivo: false, extra: devuelto };
    case 'vencido':
      return { texto: RECIBOS.estado.vencido, vivo: false, extra: devuelto };
    case 'anulado':
      return { texto: RECIBOS.estado.anulado, vivo: false, extra: devuelto };
    case 'sin_entregar':
      return { texto: RECIBOS.estado.pagado, vivo: false, extra: { texto: RECIBOS.renglon.sinEntregar, aviso: true } };
    case 'cobrado_de_mas':
      return { texto: RECIBOS.estado.cobrado_de_mas, vivo: true, extra: todoDevuelto(r) ? devuelto : { texto: RECIBOS.renglon.teLoDevolvemos, aviso: true } };
    case 'en_revision':
      return { texto: RECIBOS.estado.en_revision, vivo: true, extra: { texto: RECIBOS.renglon.enRevision, aviso: true } };
    case 'confirmando':
      return { texto: null, vivo: false, extra: null };
  }
}

/** Un renglón: el de una compra con recibo (abre su recibo) o el cobrado de más, también en revisión (abre su compra). */
function Fila({ r }: { r: ReciboEnLista }) {
  const e = estadoDe(r);
  const fecha = fechaCorta(r.fecha);
  const total = formatMXN(r.totalCents);
  const dos = e.extra !== null && DOS;
  const contenido: ReactNode = (
    <>
      <span aria-hidden className={cn(ICONO, dos)}>
        <Layers2 className="size-4" strokeWidth={1.8} />
      </span>
      {/* `.gp-t`: en computadora se deshace y el paquete y la fecha van cada uno en su columna. */}
      <span className="col-start-2 row-start-1 flex min-w-0 flex-col gap-0.5 lg:contents">
        <b className={cn(FU, 'lg:col-start-2 lg:row-start-1', dos)}>{r.paquete}</b>
        <span className={cn(CH, 'lg:col-start-3 lg:row-start-1', dos)}>
          {fecha}
          <span className="hidden lg:inline"> · {RECIBOS.canal[r.canal]}</span>
        </span>
      </span>
      {/* `.gp-n`: el total y, debajo, cómo está; en computadora, cómo está va en su columna y el total a la derecha. */}
      <span className="col-start-3 row-start-1 flex flex-col items-end gap-0.5 text-right lg:contents">
        <b className={cn('font-heading text-[20px] leading-[1.1] font-normal whitespace-nowrap lg:col-start-5 lg:row-start-1 lg:text-right', dos)}>{total}</b>
        {e.texto ? (
          <span data-vivo={e.vivo ? 'si' : 'no'} className={cn(CH, 'whitespace-nowrap lg:col-start-4 lg:row-start-1 lg:text-left', e.vivo && 'font-medium text-ink')}>
            {e.texto}
          </span>
        ) : null}
      </span>
      <ChevronRight aria-hidden className={cn(CHEV, 'col-start-4 row-start-1 lg:col-start-6', dos)} strokeWidth={1.8} />
      {e.extra ? (
        // `.gp-x`: bajo todo menos el ícono; en computadora, bajo «Cómo está» (`.gp-c3`, 2 entre los dos). El aviso, con ícono
        // y letra en tierra, sin caja (`.gp-av`). `data-aviso-fila`, no `data-aviso`: ése es el del «Listo» y con él
        // `alumna.css` apagaría «LÜMA» arriba en celular y tableta.
        <span
          data-aviso-fila={e.extra.aviso ? 'tierra' : undefined}
          className={cn(CH, 'col-span-3 col-start-2 row-start-2 flex items-start gap-1.5 [text-wrap:balance] lg:col-span-1 lg:col-start-4 lg:mt-0.5 lg:text-left', e.extra.aviso && 'text-em')}
        >
          {e.extra.aviso ? <Info aria-hidden className="mt-px size-4 shrink-0" strokeWidth={1.8} /> : null}
          <span>{e.extra.texto}</span>
        </span>
      ) : null}
    </>
  );
  if (r.estado === 'cobrado_de_mas' || r.estado === 'en_revision') {
    const aria = r.estado === 'en_revision' ? RECIBOS.filaEnRevisionAria(r.paquete, fecha, r.totalCents) : RECIBOS.filaDeMasAria(r.paquete, fecha, r.totalCents, todoDevuelto(r) ? r.devueltoCents : null);
    return (
      <FilaACompra saleId={r.saleId} aria={aria} className={FILA}>
        {contenido}
      </FilaACompra>
    );
  }
  return (
    <Link href={`/cuenta/pagos/${encodeURIComponent(r.saleId)}`} aria-label={RECIBOS.filaAria(r.paquete, fecha, r.totalCents, e.texto ?? '')} className={FILA}>
      {contenido}
    </Link>
  );
}

/** Un pago confirmándose: arriba y aparte, en su tarjeta con el aro (`.gp-conf`); abre su compra (DIBUJO-p, punto 4). */
function Confirmando({ r }: { r: ReciboEnLista }) {
  return (
    <FilaACompra
      saleId={r.saleId}
      aria={RECIBOS.confirmando.aria(r.paquete, r.totalCents)}
      className={cn(TJ, TOCA, 'grid w-full grid-cols-[36px_minmax(0,1fr)_16px] items-center gap-x-3 p-4 text-left lg:px-5')}
    >
      {/* `.gp-aro`: 22, borde de 2, una vuelta en 0.8 s; quieto con «menos movimiento». */}
      <span aria-hidden className="mx-auto size-[22px] animate-spin rounded-full border-2 border-[rgba(44,44,44,.16)] border-t-ink [animation-duration:.8s] motion-reduce:animate-none" />
      <span className="flex min-w-0 flex-col gap-0.5">
        <b className={FU}>{RECIBOS.confirmando.titulo}</b>
        <span className={CH}>{RECIBOS.confirmando.detalle(r.paquete, r.totalCents)}</span>
      </span>
      <ChevronRight aria-hidden className={CHEV} strokeWidth={1.8} />
    </FilaACompra>
  );
}

/** El cuerpo de Pagos y recibos: la lista (con el pago confirmándose arriba) o, sin compras, la vacía. */
export function RecibosLista({ recibos }: { recibos: ReciboEnLista[] }) {
  if (recibos.length === 0) {
    return (
      // `.gp-vac`: a la izquierda, 16 entre piezas; el ícono en su círculo blanco de 44.
      <section className="flex flex-col items-start gap-4 pt-1">
        <span aria-hidden className="grid size-11 place-items-center rounded-full bg-(--a-card)">
          <ReceiptText className="size-5" strokeWidth={1.8} />
        </span>
        <h2 className="font-heading text-(length:--a-l-h2) leading-[1.15] font-normal [text-wrap:balance]">
          <TituloE t={{ antes: RECIBOS.vacia.titulo.antes, enfasis: RECIBOS.vacia.titulo.enfasis }} />
        </h2>
        <Link href="/paquetes" className={aButton({ variant: 'primary' })}>
          {RECIBOS.vacia.boton}
        </Link>
      </section>
    );
  }
  const confirmando = recibos.filter((r) => r.estado === 'confirmando');
  const lista = recibos.filter((r) => r.estado !== 'confirmando');
  return (
    <>
      {confirmando.map((r) => (
        <Confirmando key={r.saleId} r={r} />
      ))}
      {lista.length ? (
        <section className={cn(TJ, 'px-4 py-0.5 lg:px-5 lg:py-1.5')}>
          {/* `.gp-hd`: solo en computadora; 14 arriba y 10 abajo, con su línea. */}
          <div aria-hidden className={cn('hidden items-center border-b border-(--a-hair) pt-3.5 pb-2.5 lg:grid', COLS_PC)}>
            <span />
            {RECIBOS.columnas.map((c, i) => (
              <span key={c} className={cn(ET, i === 3 && 'text-right')}>
                {c}
              </span>
            ))}
            <span />
          </div>
          <ul className="m-0 list-none p-0">
            {lista.map((r) => (
              <li key={r.saleId} className="border-t border-(--a-hair) first:border-t-0">
                <Fila r={r} />
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </>
  );
}
