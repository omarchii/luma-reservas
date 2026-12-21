'use client';

import { X } from 'lucide-react';
import { AButton } from '@/components/alumna/button';
import { CABECERA_CEL, CIRCULO_CAMPANA, CerrarHija } from '@/components/alumna/cerrar-hija';
import { CoachAvatar } from '@/components/alumna/coach-avatar';
import { TituloE } from '@/components/alumna/espera/piezas';
import { ET } from '@/components/alumna/et';
import { Marca } from '@/components/alumna/marca';
import { ANotice } from '@/components/alumna/notice';
import { PlanesLista } from '@/components/alumna/paquetes/planes-lista';
import { aInlineLink } from '@/components/alumna/text-link';
import { ELIGE_PAQUETE, PAGO } from '@/lib/alumna/compra-textos';
import { cn } from '@/lib/utils';
import type { AccionesElige, DatosElige, EstadoElige, Falla } from './elige-paquete';
import { noAlcanzaEn, opcionDe } from './elige-paquete';
import { EscribirEstudio, escribirPor } from './escribir-estudio';
import { RelojApartado } from './reloj-apartado';

const T = ELIGE_PAQUETE;
/** `.t1` de celular y tableta: el `H1` de `cabecera.tsx`, sin importar de ahí la campana (y sus acciones) que no va aquí. */
const H1 = 'font-heading text-(length:--a-l-h1) leading-[1.1] tracking-[-0.025em] [text-wrap:balance]';

/**
 * La ✕ (`.gn-b-x`, D-32): la de las páginas hijas, en el lugar de la campana. Mientras espera al servidor, apagada
 * (`[disabled]{opacity:.35;cursor:not-allowed}`): un botón quieto con el mismo círculo.
 */
export function CerrarElige({ datos, estado, className }: { datos: DatosElige; estado: EstadoElige; className?: string }) {
  if (estado.ocupado) {
    return (
      <button type="button" aria-label={T.cerrarAria} disabled className={cn(CIRCULO_CAMPANA, 'disabled:cursor-not-allowed disabled:opacity-35', className)}>
        <X aria-hidden className="size-4" strokeWidth={2} />
      </button>
    );
  }
  return <CerrarHija href={datos.madre.href} nombre={datos.madre.nombre} className={className} />;
}

/** Una frase de dos en dos renglones (`dosR` del dibujo). */
function DosRenglones({ texto }: { texto: string }) {
  const i = texto.indexOf('. ');
  if (i < 0) return texto;
  return (
    <>
      <span className="block">{texto.slice(0, i + 1)}</span> <span className="block">{texto.slice(i + 2)}</span>
    </>
  );
}

function TextoFalla({ falla }: { falla: Falla }) {
  if (falla.tipo === 'red') return <DosRenglones texto={T.sinInternet} />;
  if (falla.tipo === 'muchos')
    return (
      <>
        <span className="block font-medium">{PAGO.muchos.fuerte}</span> <span className="block">{PAGO.muchos.resto}</span>
      </>
    );
  return falla.mensaje;
}

/**
 * Lo que va junto al botón (`notaB`, `.nota.gn-b-n`): el error, solo; o, con un paquete que no alcanza marcado, «Este
 * paquete no aparta tu lugar.». En el pie de celular va al centro, del ancho de su texto (`.pie{align-items:center}`).
 */
export function NotaPie({ datos, estado, sel, className }: { datos: DatosElige; estado: EstadoElige; sel: string | null; className?: string }) {
  if (estado.falla)
    return (
      <ANotice tone="error" className={className}>
        <TextoFalla falla={estado.falla} />
      </ANotice>
    );
  if (sel && noAlcanzaEn(datos)(sel))
    return (
      <ANotice live className={className}>
        {T.noAparta}
      </ANotice>
    );
  return null;
}

/** «¿Es tu primera vez? Pide tu clase muestra por **WhatsApp**» (`.gn-b-nva`, elección `gnbnva` = `liga`). Con un error, no va. */
export function PrimeraVez({ datos, estado, className }: { datos: DatosElige; estado: EstadoElige; className?: string }) {
  if (!datos.whatsappMuestra || estado.falla) return null;
  return (
    <p className={cn('text-sm leading-[1.45] text-(--a-txt2)', className)}>
      <span className="inline-block">{T.primeraVez.pregunta}</span>{' '}
      <span className="inline-block">
        {T.primeraVez.pide}{' '}
        <a href={datos.whatsappMuestra} target="_blank" rel="noopener noreferrer" className={aInlineLink}>
          {T.primeraVez.liga}
        </a>
      </span>
    </p>
  );
}

/**
 * Celular y tableta (`celB`): LÜMA y la ✕; su clase chica arriba (`.gn-b-cl`); el título; las tarjetas como opciones y el
 * botón pegado abajo (`.gn-b-pie`). En celular la página llena la pantalla y el botón queda abajo aunque la lista sea
 * corta (`min-height` de `.gn-b-pag`); en tableta (la columna de 560 del marco) sigue a la lista, 4 px abajo, y solo se
 * pega si la lista no cabe.
 */
export function EligeCelular({ datos, estado, acciones }: { datos: DatosElige; estado: EstadoElige; acciones: AccionesElige }) {
  const { clase } = datos;
  const sel = estado.selCel;
  const o = opcionDe(datos, sel);
  const fuera = !!sel && noAlcanzaEn(datos)(sel);
  const escribir = escribirPor(estado.falla, datos.escribirUrl);
  return (
    <>
      <div className={CABECERA_CEL}>
        <Marca className="mr-auto" />
        <CerrarElige datos={datos} estado={estado} />
      </div>
      {/* `.gn-b-pag`: 20 entre piezas. 84 = los 20 de arriba de la columna, la cabecera (40) y sus 24; `-mb-8` quita el aire de abajo de la columna. */}
      <div data-vista="cel" className="flex flex-col gap-5 max-lg:-mb-8 max-[599px]:min-h-[calc(var(--a-alto)-env(safe-area-inset-top)-84px)] lg:hidden">
        {clase ? (
          <section aria-label={T.tuClase} className={cn('flex items-center gap-3 border-b border-ink/10 pb-4 transition-opacity duration-200 motion-reduce:transition-none', fuera && 'opacity-45')}>
            <CoachAvatar coach={clase.coach} size="m" />
            <span className="flex min-w-0 flex-col gap-0.5">
              <b className="font-medium">{clase.cuando}</b>
              {clase.coachCel ? <span className="text-sm leading-[1.45] text-(--a-txt2)">{clase.coachCel}</span> : null}
              {clase.pagandoHasta ? <RelojApartado hasta={clase.pagandoHasta} ahora={datos.ahora} className="mt-0.5" /> : null}
            </span>
          </section>
        ) : null}
        <div className="flex flex-col gap-1">
          <p className={ET}>{T.etiqueta}</p>
          <h1 className={H1}>
            <TituloE t={T.titulo} />
          </h1>
          <PrimeraVez datos={datos} estado={estado} className="mt-1.5" />
        </div>
        <PlanesLista
          plans={datos.plans}
          eleccion={{ sel, onSel: acciones.elegirCel, ocupado: estado.ocupado, noAlcanza: noAlcanzaEn(datos), aria: T.paquetesAria, noAlcanzaTexto: T.noAlcanza }}
        />
        {/* `.gn-b-pie`: pegado abajo sobre un degradado del fondo, 16 arriba y 20 abajo, 12 entre la nota y el botón. */}
        <div className="sticky bottom-0 z-[4] -mx-5 mt-auto flex flex-col gap-3 bg-[linear-gradient(180deg,transparent,var(--background)_16px)] px-5 pt-4 pb-[calc(20px+env(safe-area-inset-bottom))] min-[600px]:mt-1">
          <NotaPie datos={datos} estado={estado} sel={sel} className="self-center text-left" />
          {escribir ? (
            <EscribirEstudio href={escribir} />
          ) : o ? (
            <AButton block data-continuar loading={estado.ocupado} onClick={() => acciones.continuar('cel')}>
              {T.continuar(o.priceCents)}
            </AButton>
          ) : (
            <AButton block data-continuar disabled>
              {T.ninguno}
            </AButton>
          )}
        </div>
      </div>
    </>
  );
}
