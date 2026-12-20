'use client';

import { AnchoPagina } from '@/components/kit/ancho-pagina';
import { ConLado } from '@/components/kit/con-lado';
import { useState } from 'react';
import { HojaCancelarClase } from '@/app/panel/clases/hoja-cancelar-clase';
import { HojaHora } from '@/app/panel/clases/hoja-mover';
import { HojasDeClasesProvider } from '@/app/panel/clases/hojas';
import { VistaClase } from '@/app/panel/clases/vista-clase';
import { VistaDia } from '@/app/panel/clases/vista-dia';
import type { VentanaDeDias } from '@/lib/panel/clases/ventana';
import type { ClaseEquipo } from '@/lib/equipo/dia';
import type { ParaMover } from '@/lib/equipo/para-mover';
import { AHORA, HOY, PERMISOS_GERENCIA, diaDelSalon, type EstadoSalon } from './datos';

/** Las hojas que se abren encima (T7): cancelar la clase y moverla. */
export const HOJAS_SALON = ['cancelar', 'mover'] as const;
export type HojaSalon = (typeof HOJAS_SALON)[number];

const VENTANA: VentanaDeDias = { hoy: HOY, desde: '2026-11-09', vistaHasta: '2026-12-16', abiertosAntes: [], armadoHasta: '2026-12-23', descansa: [], descansosConClase: [], listaAbreMinutos: 30 };
const PERMISOS = new Set(PERMISOS_GERENCIA);
const nada = () => {};

/**
 * Clases con la clase de las 9:00 abierta, como la arma `ClasesVista`: en celular y tableta, la clase sola (`enAngosto="sola"`);
 * en computadora, el día a la izquierda y la clase a la derecha. Sin servidor: los datos son los del dibujo (`datos.ts`).
 */
export function MuestraSalonPago({ estado, hoja = null }: { estado: EstadoSalon; hoja?: HojaSalon | null }) {
  const clases = diaDelSalon(estado);
  const abierta = clases[1];
  const [open, setOpen] = useState(true);
  return (
    <HojasDeClasesProvider
      contexto={{ permisos: PERMISOS, ventana: VENTANA, dia: HOY, titulo: 'Clases', ir: nada, abrirClase: nada, cerrarClase: nada, yendo: false, yendoA: null, yendoAClase: null, ahora: AHORA, ocupar: () => nada }}
    >
      <AnchoPagina data-muestra="salon-pago" data-estado={estado}>
        <ConLado ladoLabel="La clase" enAngosto="sola" lado={<VistaClase clase={abierta} error={null} alCerrar={nada} />}>
          <VistaDia dia={HOY} clases={clases} error={null} claseAbierta={abierta.id} />
        </ConLado>
      </AnchoPagina>
      {hoja === 'cancelar' && <HojaCancelarClase hoja={{ tipo: 'cancelar-clase', clase: abierta }} open={open} onOpenChange={setOpen} />}
      {hoja === 'mover' && <HojaHora hoja={{ tipo: 'mover', clase: abierta }} open={open} onOpenChange={setOpen} leer={async () => ({ ok: true, data: paraMoverDe(clases, abierta) })} />}
    </HojasDeClasesProvider>
  );
}

/** Lo que leería «Mover la clase» de la escena: su día, a quiénes les llega el aviso y los lugares en pago (como `paraMover`). */
function paraMoverDe(delDia: ClaseEquipo[], c: ClaseEquipo): ParaMover {
  const enPago = c.lugares.flatMap((l) => (l.enPago && !l.reserva ? [l.enPago] : []));
  return { delDia, avisara: { alumnas: c.ocupados, enEspera: 0 }, sinCuenta: false, cierraMinutos: 0, ...(enPago.length > 0 ? { lugaresEnPago: enPago } : {}) };
}
