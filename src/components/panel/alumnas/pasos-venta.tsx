'use client';

import { Calendar, ChevronRight, Ticket } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { ComoPaga, LigasDelPago, apoyoDelPago } from '@/components/panel/alumnas/como-paga';
import { ElegirPaquete } from '@/components/panel/alumnas/elegir-paquete';
import { LIGA } from '@/components/kit/renglon-dato';
import { BotonesHoja, CuerpoHojaD33, Pie, Tropiezo } from '@/components/panel/hoja-d33';
import { Button } from '@/components/ui/button';
import type { PaqueteParaVender } from '@/lib/equipo/para-vender';
import { cuentaDelPago, pagoParaEnviar, type EstadoPago } from '@/lib/panel/alumnas/pago';

/*
 * Los pasos de vender (tarea 4): el paquete (`paqueteP`, p2-linea.js:282-283) y «¿Cómo paga?» (`pago6`, p6-linea.js:274-283).
 * `PasoPago` y `SinPaquetes` son los de las cuatro hojas que venden (4, 9, 13 y 14): una sola regla para el botón, la cortesía
 * y solo cortesía. Aquí, y no en `src/app/panel/alumnas/`, porque las entradas de Clases (13 y 14) no importan de `src/app/`.
 */

/** Sin paquetes a la venta (el dibujo no lo trae; spec 3, «Vacío»; D-A5: la comprobación visual lo confirma). El mismo en las cuatro hojas. */
export function SinPaquetes() {
  return <Tropiezo icono={<Ticket />} titulo="No hay paquetes a la venta" />;
}

/**
 * «No hay paquetes a la venta» como hoja entera que solo avisa (dibujo de lo apartado, grupo G, `g-sin`, aprobado el
 * 2026-12-12): la hoja pone el ícono, ese título y la ✕, sin botones (D-67); esto es lo de adentro: un renglón que dice dónde
 * se arregla (`.pie` sin ícono, linea.css:120) y, para quien puede cambiar los paquetes, «Ir a Paquetes ›» (punto 11, CON la
 * liga; `ligaAPaquetes`, `venta.ts`), al centro y pegada al renglón (`margin:-10px 0 -8px` sobre el espacio de 18 de la hoja: 8). Pieza común: la puede usar
 * cualquier hoja que venda desde su inicio; el alta (grupo H) lleva otra cara.
 */
export function AvisoSinPaquetes({ liga }: { liga: string | null }) {
  return (
    <div className="flex flex-col">
      <Pie icono={null}>Se ponen a la venta en Ajustes, en Paquetes.</Pie>
      {liga ? (
        <Link href={liga} className={`${LIGA} mt-2 -mb-2 gap-2 self-center`}>
          Ir a Paquetes
          <ChevronRight className="size-4" strokeWidth={1.8} aria-hidden />
        </Link>
      ) : null}
    </div>
  );
}

/**
 * El paso del paquete al vender desde la ficha. «Empieza …» se queda en computadora: dice cuándo vence lo que se cobra (D-54).
 * En celular va un solo renglón de apoyo (regla del 2026-12-11; decidido el 2026-12-12): el de arriba («Le quedan…»). Va en
 * `secundarias` y no en `apoyo`: oculto, en `apoyo` dejaría su caja vacía y un espacio de más. Como el apoyo, con error no sale.
 * `apoyoSiempre` (solo cortesía, sin renglón arriba: `bajoTituloDeVenta`): «Empieza …» en todos los anchos (lo apartado, G).
 */
export function PasoPaquete({ paquetes, elegido, alElegir, apoyo, apoyoSiempre = false, error, alSeguir, alCerrar, seguir = 'Seguir: cómo paga' }: { paquetes: PaqueteParaVender[]; elegido: string | null; alElegir: (key: string) => void; apoyo: string | null; apoyoSiempre?: boolean; error: string | null; alSeguir: () => void; alCerrar: () => void; /** El botón: «Seguir: cómo paga»; con solo cortesía, «Seguir» (`titulosDeVenta`). */ seguir?: string }) {
  const soloPc: ReactNode = apoyo ? (
    <div className={apoyoSiempre ? undefined : 'max-lg:hidden'}>
      <Pie icono={<Calendar />}>{apoyo}</Pie>
    </div>
  ) : null;
  return (
    <CuerpoHojaD33
      secundarias={soloPc}
      error={error}
      botones={<BotonesHoja principal={<Button onClick={alSeguir} disabled={!elegido}>{seguir}</Button>} secundario={<Button variant="outline" onClick={alCerrar}>No, todavía no</Button>} />}
    >
      {paquetes.length === 0 ? <SinPaquetes /> : <ElegirPaquete paquetes={paquetes} elegido={elegido} alElegir={alElegir} />}
    </CuerpoHojaD33>
  );
}

export type PropsPasoPago = {
  paquete: PaqueteParaVender;
  /** Abajo en la boleta: `abajoDeLaBoleta`, `venceEl` o `abajoDeLaClase` (`venta.ts`). */
  abajo: string;
  pago: EstadoPago;
  alCambiar: (e: EstadoPago) => void;
  /** De `Ficha.puede` o de `ParaVender.puede`. Sin `vender`, ni las formas ni la liga (solo cortesía: `pagoAlEmpezar`). */
  puede: { vender: boolean; cortesia: boolean };
  error: string | null;
  guardando: boolean;
  alRegresar: () => void;
  alPagar: () => void;
  /** Lo que nombra el botón: `QUE_ALTA`, `QUE_LLEGO`, `QUE_VENDER_Y_RESERVAR`; desde la ficha, nada. */
  que?: string | null;
  /** El botón mientras guarda: «Un momento…» (p6-linea.js:283 y 302), «Dándola de alta…» (p2-linea.js:303), «Reservando…» (p2-linea.js:330). */
  guardandoTexto?: string;
  /** Mientras se vuelven a leer los paquetes (`pideReleer`, `esDeLaMuestra`), el botón va apagado. */
  releyendo?: boolean;
  /** Arriba de la boleta: los puntitos de las hojas de varios pasos (9, 13 y 14). */
  arriba?: ReactNode;
};

/**
 * «¿Cómo paga …?»: mientras guarda, su texto sin «Regresar» (`b1va`), el botón apagado sin perder el foco (`loading`: sin
 * `disabled`, `button.tsx`) y las formas, los montos y las ligas apagados (revisión aparte, B1 y M5). Las ligas van debajo
 * de las formas y antes del apoyo, sin error (`pago6h`; revisión aparte, M3). El título lo pone cada hoja (`CambiaEncabezado`;
 * sin ícono: es un paso que sigue dentro de la hoja, respuesta 5 del usuario).
 */
export function PasoPago({ paquete, abajo, pago, alCambiar, puede, error, guardando, alRegresar, alPagar, que = null, guardandoTexto = 'Un momento…', releyendo = false, arriba }: PropsPasoPago) {
  const cuenta = cuentaDelPago(pago, paquete.priceCents, que);
  const conPermiso = pago.cortesia ? puede.cortesia : puede.vender;
  const listo = cuenta.boton.listo && conPermiso && !releyendo && pagoParaEnviar(pago, paquete.priceCents) !== null;
  return (
    <CuerpoHojaD33
      apoyo={apoyoDelPago(cuenta)}
      error={error}
      botones={
        <BotonesHoja
          principal={
            <Button onClick={alPagar} disabled={!listo} loading={guardando}>
              {guardando ? guardandoTexto : cuenta.boton.texto}
            </Button>
          }
          secundario={guardando ? undefined : <Button variant="outline" onClick={alRegresar}>Regresar</Button>}
        />
      }
    >
      {arriba}
      <ComoPaga paquete={paquete} abajo={abajo} estado={pago} alCambiar={alCambiar} conFormas={puede.vender} apagado={guardando} />
      {/* «Es cortesía» y «Diferentes formas de pago» en un renglón (crítica 1, 2026-12-15); sin vender (solo cortesía), ninguna. */}
      {!error && puede.vender ? <LigasDelPago estado={pago} alCambiar={alCambiar} cortesia={puede.cortesia} apagado={guardando} /> : null}
    </CuerpoHojaD33>
  );
}
