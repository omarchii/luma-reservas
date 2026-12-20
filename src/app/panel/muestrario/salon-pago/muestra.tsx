'use client';

import { AnchoPagina } from '@/components/kit/ancho-pagina';
import { ConLado } from '@/components/kit/con-lado';
import { HojasDeClasesProvider } from '@/app/panel/clases/hojas';
import { VistaClase } from '@/app/panel/clases/vista-clase';
import { VistaDia } from '@/app/panel/clases/vista-dia';
import type { VentanaDeDias } from '@/lib/panel/clases/ventana';
import { AHORA, HOY, PERMISOS_GERENCIA, diaDelSalon, type EstadoSalon } from './datos';

const VENTANA: VentanaDeDias = { hoy: HOY, desde: '2026-11-09', vistaHasta: '2026-12-16', abiertosAntes: [], armadoHasta: '2026-12-23', descansa: [], descansosConClase: [], listaAbreMinutos: 30 };
const PERMISOS = new Set(PERMISOS_GERENCIA);
const nada = () => {};

/**
 * Clases con la clase de las 9:00 abierta, como la arma `ClasesVista`: en celular y tableta, la clase sola (`enAngosto="sola"`);
 * en computadora, el día a la izquierda y la clase a la derecha. Sin servidor: los datos son los del dibujo (`datos.ts`).
 */
export function MuestraSalonPago({ estado }: { estado: EstadoSalon }) {
  const clases = diaDelSalon(estado);
  const abierta = clases[1];
  return (
    <HojasDeClasesProvider
      contexto={{ permisos: PERMISOS, ventana: VENTANA, dia: HOY, titulo: 'Clases', ir: nada, abrirClase: nada, cerrarClase: nada, yendo: false, yendoA: null, yendoAClase: null, ahora: AHORA, ocupar: () => nada }}
    >
      <AnchoPagina data-muestra="salon-pago" data-estado={estado}>
        <ConLado ladoLabel="La clase" enAngosto="sola" lado={<VistaClase clase={abierta} error={null} alCerrar={nada} />}>
          <VistaDia dia={HOY} clases={clases} error={null} claseAbierta={abierta.id} />
        </ConLado>
      </AnchoPagina>
    </HojasDeClasesProvider>
  );
}
