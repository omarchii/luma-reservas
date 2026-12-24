'use client';

import { AButton } from '@/components/alumna/button';
import { CoachAvatar } from '@/components/alumna/coach-avatar';
import { TituloE } from '@/components/alumna/espera/piezas';
import { ET } from '@/components/alumna/et';
import { Hora } from '@/components/alumna/hora';
import { FechaColumna } from '@/components/alumna/horario/fecha-columna';
import { BuenoSaber } from '@/components/alumna/paquetes/bueno-saber';
import { PaquetesElige } from '@/components/alumna/paquetes/elige';
import { ELIGE_PAQUETE } from '@/lib/alumna/compra-textos';
import { cn } from '@/lib/utils';
import type { AccionesElige, DatosElige, EstadoElige } from './elige-paquete';
import { noAlcanzaEn } from './elige-paquete';
import { CerrarElige, NotaPie, PrimeraVez } from './elige-paquete-celular';
import { EscribirEstudio, escribirPor } from './escribir-estudio';
import { RelojApartado } from './reloj-apartado';

const T = ELIGE_PAQUETE;

/**
 * Computadora (`pcB`): el título con la ✕ al final de su renglón (donde va la campana, abajo con él); las fichas y la
 * tarjeta de detalle de Paquetes (`PaquetesElige`, reutilizada) con «Continuar» en la tarjeta, sin precio; la nota entre la
 * tarjeta y «Lo que te sale cada clase».
 */
export function EligeCompu({ datos, estado, acciones }: { datos: DatosElige; estado: EstadoElige; acciones: AccionesElige }) {
  const sel = estado.selPc;
  const escribir = escribirPor(estado.falla, datos.escribirUrl);
  return (
    <div data-vista="pc" className="hidden lg:flex lg:flex-col lg:gap-6">
      <header className="flex items-end justify-between gap-4">
        <div className="flex flex-col gap-1.5">
          <p className={ET}>{T.etiqueta}</p>
          <h1 className="font-heading text-[40px] leading-[1.1] tracking-[-0.025em]">
            <TituloE t={T.titulo} />
          </h1>
        </div>
        <CerrarElige datos={datos} estado={estado} />
      </header>
      {/* `.gn-b-nva{margin-top:6px}`, además de los 24 entre piezas (`n-b-nva-1280`). */}
      <PrimeraVez datos={datos} estado={estado} className="mt-1.5" />
      <PaquetesElige
        plans={datos.plans}
        eleccion={{
          sel: sel ?? '',
          onSel: acciones.elegirPc,
          ocupado: estado.ocupado,
          noAlcanza: noAlcanzaEn(datos),
          noAlcanzaTexto: T.noAlcanza,
          accion: escribir ? (
            <EscribirEstudio href={escribir} />
          ) : (
            <AButton block data-continuar loading={estado.ocupado} onClick={() => acciones.continuar('pc')}>
              {T.continuar()}
            </AButton>
          ),
          debajo: <NotaPie datos={datos} estado={estado} sel={sel} />,
        }}
      />
    </div>
  );
}

/**
 * La columna derecha (`.cu-g`): «Tu clase» (`.gn-b-rt`: la foto en arco, «HOY · LUNES 30», la hora y «Con Mary Tere ·
 * 50 minutos»; abajo, tras su línea, «Reformer 3» y, si volvió de Pago, su reloj) sobre «Bueno saber». Con un paquete que no
 * alcanza elegido, «Tu clase» se apaga (`.gn-b-fuera`, al 45 % en 200 ms).
 */
export function TuClaseRail({ datos, estado }: { datos: DatosElige; estado: EstadoElige }) {
  const { clase } = datos;
  const fuera = !!estado.selPc && noAlcanzaEn(datos)(estado.selPc);
  return (
    <>
      {clase ? (
        <section aria-label={T.tuClase} className={cn('flex flex-col gap-3 transition-opacity duration-200 motion-reduce:transition-none', fuera && 'opacity-45')}>
          <h2 className={`font-sans ${ET}`}>{T.tuClase}</h2>
          <div className="flex flex-col gap-3.5 rounded-[24px] bg-(--a-card) px-5 py-[18px] shadow-(--a-card-shadow)">
            <div className="flex items-center gap-4">
              <CoachAvatar coach={clase.coach} size="l" />
              <span className="flex min-w-0 flex-1 flex-col gap-[3px]">
                <FechaColumna day={clase.day} />
                <Hora time={clase.time} />
                <span className="text-sm text-(--a-txt2)">{clase.coachPc}</span>
              </span>
            </div>
            {clase.reformerTxt ? (
              <p className="flex flex-col items-start gap-1 border-t border-ink/10 pt-3.5">
                <span className="font-medium">{clase.reformerTxt}</span>
                {clase.pagandoHasta ? <RelojApartado hasta={clase.pagandoHasta} ahora={datos.ahora} /> : null}
              </p>
            ) : null}
          </div>
        </section>
      ) : null}
      <section aria-label={T.buenoSaber} className="flex flex-col gap-3">
        <h2 className={`font-sans ${ET}`}>{T.buenoSaber}</h2>
        <BuenoSaber rules={datos.reglas} />
      </section>
    </>
  );
}
