'use client';

import { MessageCircle, Phone } from 'lucide-react';
import { useRef, useState } from 'react';
import { aButton } from '@/components/alumna/button';
import { alTitulo } from '@/components/alumna/foco-al-titulo';
import { APARTE } from '@/components/alumna/se-abre';
import { ASheet, ASheetHeader, type ASheetProps } from '@/components/alumna/sheet';
import { ATextLink } from '@/components/alumna/text-link';
import { TRANSFERIR } from '@/lib/alumna/compra-textos';
import type { DatosTransferir } from '@/lib/alumna/escribenos';
import { cn } from '@/lib/utils';

/*
 * «¿Prefieres transferir?» en Pago (parte w del dibujo de la compra: la hoja, 1797936606-e792; la liga, 1797937337-4fbb;
 * `mas-3e-w.css` y `mas-3e-w2.css`). La transferencia no se cobra en la app: la hoja solo dice con quién hablar y no mueve
 * nada. Su compra sigue abierta detrás.
 */

/**
 * Las medidas de `.gw-h` donde no son las de siempre de `ASheet`. Celular: 20 entre piezas, la ✕ de 40 (se toca en 44) a 16 de
 * arriba y la cabeza encima de la franja de la manija, que si no le tapaba la orilla (como `HOJA` de `sin-clases-compra`).
 * Tableta y computadora: ventana de 440 con 36 de aire arriba y la ✕ de 36 a 16 de su esquina. El título lleva 28 a cada
 * lado: así su primer renglón nunca llega a la ✕.
 */
const HOJA =
  '[--a-hueco:20px] [&_h2]:px-7 [&_h2]:[text-wrap:balance] max-[600px]:[&_[data-cerrar]]:-top-5 max-[600px]:[&_[data-cerrar]]:size-10 max-[600px]:[&_[data-cerrar]]:after:absolute max-[600px]:[&_[data-cerrar]]:after:-inset-0.5 max-[600px]:[&_[data-cabeza]]:z-30 max-[600px]:[&_[data-cabeza]]:pointer-events-none max-[600px]:[&_[data-cabeza]>*]:pointer-events-auto min-[600px]:max-lg:w-[440px] min-[600px]:max-lg:pt-9 lg:pt-9 min-[600px]:[&_[data-cerrar]]:-top-5 min-[600px]:[&_[data-cerrar]]:-right-5 min-[600px]:[&_[data-cerrar]]:size-9';

const ICONO = 'size-[18px]!';

/** Lo que se ve. `conClase`: el boleto enseña su clase; solo entonces va el renglón del lugar y el mensaje la nombra. */
export function HojaTransferir({ open, datos, conClase, onClose, regresa }: { open: boolean; datos: DatosTransferir; conClase: boolean; onClose: () => void; /** A dónde regresa el foco al cerrarla. */ regresa?: ASheetProps['finalFocus'] }) {
  const T = TRANSFERIR;
  const whatsapp = datos.whatsapp && (conClase ? datos.whatsapp.conClase : datos.whatsapp.sinClase);
  return (
    <ASheet open={open} onClose={onClose} size="ofertaFin" finalFocus={regresa} className={HOJA}>
      <ASheetHeader
        center
        compact
        title={
          <>
            {T.titulo.antes}
            {'\u00a0'}
            <em className="not-italic">{T.titulo.enfasis}</em>
          </>
        }
        lead={conClase ? T.lugar : undefined}
        // Del título al renglón, 8 (6 de la cabeza y 2).
        leadClassName="mt-0.5"
        className="min-[600px]:pt-0"
      />
      <div className="flex w-full flex-col gap-2">
        {whatsapp ? (
          <a href={whatsapp} target="_blank" rel="noreferrer" className={aButton({ block: true })}>
            <MessageCircle aria-hidden strokeWidth={1.8} className={ICONO} />
            {T.whatsapp}
            {APARTE}
          </a>
        ) : null}
        {datos.telefono ? (
          <a href={datos.telefono.url} aria-label={T.llamarAria(datos.telefono.texto)} className={aButton({ variant: whatsapp ? 'outline' : 'primary', block: true })}>
            <Phone aria-hidden strokeWidth={1.8} className={ICONO} />
            {T.llamar(datos.telefono.texto)}
          </a>
        ) : null}
        {/* Sin WhatsApp ni teléfono: Escríbenos, que enseña lo que el estudio sí tenga. Con carga completa: `<a>` (R2). */}
        {!whatsapp && !datos.telefono ? (
          <a href="/cuenta/escribenos" className={aButton({ block: true })}>
            {T.escribenos}
          </a>
        ) : null}
      </div>
    </ASheet>
  );
}

/**
 * La liga, justo arriba de la tarjeta, sola en su renglón: a la izquierda en celular y al centro desde 600 px. Mide 44 y se come
 * 10 (12 desde 600) del espacio entre piezas, arriba y abajo. `sale`: se puede pagar desde aquí. `escondida`: hay un cobro en
 * camino; no se ve, ni se toca ni se enfoca, pero guarda su lugar. Si deja de verse con la hoja abierta (la compra se cerró o
 * cambió), la hoja se cierra con ella y no vuelve a abrirse sola; el foco va entonces al título de Pago.
 * `sinAbrir`: el formulario de la tarjeta no cargó; la liga ya no va, pero la hoja que ella ya abrió se queda hasta que la cierre.
 */
export function Transferir({ datos, conClase, sale, escondida, sinAbrir = false }: { datos: DatosTransferir; conClase: boolean; sale: boolean; escondida: boolean; sinAbrir?: boolean }) {
  const [abierta, setAbierta] = useState(false);
  const liga = useRef<HTMLButtonElement>(null);
  const seVe = sale && !escondida;
  const puede = seVe || (sinAbrir && !escondida);
  if (abierta && !puede) setAbierta(false);
  return (
    <>
      {sale ? (
        <div className="-my-2.5 flex min-[600px]:-my-3 min-[600px]:justify-center">
          <ATextLink ref={liga} data-liga-transferir aria-haspopup="dialog" aria-expanded={abierta} aria-hidden={escondida || undefined} tabIndex={escondida ? -1 : undefined} onClick={() => setAbierta(true)} className={cn('whitespace-nowrap', escondida && 'invisible')}>
            {TRANSFERIR.liga}
          </ATextLink>
        </div>
      ) : null}
      <HojaTransferir open={abierta && puede} datos={datos} conClase={conClase} onClose={() => setAbierta(false)} regresa={() => (seVe ? liga.current : alTitulo())} />
    </>
  );
}
