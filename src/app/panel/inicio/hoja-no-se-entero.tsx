'use client';

import { BellOff, Phone } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { BoletoClase } from '@/components/panel/boleto-clase';
import { Hueso } from '@/components/panel/forma';
import { BotonesHoja, CuerpoHojaD33, HojaD33, Pie } from '@/components/panel/hoja-d33';
import { avisarListo } from '@/components/panel/listo';
import { Button } from '@/components/ui/button';
import { studioDate } from '@/lib/booking/time';
import type { Tarjeta } from '@/lib/equipo/inicio/te-esperan';
import { YA_NO_HACE_FALTA } from '@/lib/equipo/inicio/textos';
import { NETWORK_ERROR } from '@/lib/messages';
import { diaDeLaClase } from '@/lib/panel/reservar';
import { noSeEnteroAction, yaSeEnteroAction } from './actions';
import { loQuePaso, noSeGuardo, noSupimos } from './hojas-textos';
import { LeyendoHoja, esperar, useALaVista, useLeerAlAbrir, useUltima } from './piezas-de-hoja';
import { TelefonoDeHoja } from './telefono-de-hoja';

export type TarjetaNoSeEntero = Extract<Tarjeta, { tipo: 'no_se_entero' }>;
type Acciones = { leer: typeof noSeEnteroAction; enterada: typeof yaSeEnteroAction };
const ACCIONES: Acciones = { leer: noSeEnteroAction, enterada: yaSeEnteroAction };

type Props = {
  /** La que se tocó; null, cerrada. Siempre montada: Base UI no anima lo que nace abierto. */
  tarjeta: TarjetaNoSeEntero | null;
  conApellido: boolean;
  ahora: Date;
  alCerrar: () => void;
  /** Ya se enteró (o ya no hace falta): la tarjeta se va. */
  alQuitar: (t: TarjetaNoSeEntero) => void;
  /** Solo el muestrario y las pruebas: con datos armados. */
  acciones?: Acciones;
};

/**
 * «Natalia no se ha enterado» (spec, sección 6): qué pasó con su clase, su teléfono y «Ya se enteró». Sin
 * página propia en el dibujo: la hoja de cumpleaños que no viene (p3 y p4) con el boleto de cancelar una clase (p9 y p10).
 * De qué no se ha enterado lo dice el boleto. El teléfono lo manda el servidor a quien puede tener la tarjeta (spec, 5.2 y 9), aunque no
 * tenga `alumnas.ver`.
 */
export function HojaNoSeEntero({ tarjeta, conApellido, ahora, alCerrar, alQuitar, acciones = ACCIONES }: Props) {
  const ultima = useUltima(tarjeta && { t: tarjeta, titulo: `${conApellido ? `${tarjeta.alumna.name} ${tarjeta.alumna.lastName}` : tarjeta.alumna.name} no se ha enterado` });
  const alumna = ultima?.valor.t.alumna;
  return (
    <HojaD33
      open={tarjeta !== null}
      onOpenChange={(abierta) => !abierta && alCerrar()}
      icono={<Phone />}
      titulo={ultima?.valor.titulo ?? ''}
      bajoTitulo={alumna && `${alumna.name} ${alumna.lastName}`.trim()}
      botones={null}
      className="[&_h2]:wrap-anywhere"
    >
      {ultima && (
        <ContenidoNoSeEntero key={ultima.vez} t={ultima.valor.t} titulo={ultima.valor.titulo} ahora={ahora} acciones={acciones} alCerrar={alCerrar} alQuitar={() => alQuitar(ultima.valor.t)} />
      )}
    </HojaD33>
  );
}

type PropsContenido = { t: TarjetaNoSeEntero; titulo: string; ahora: Date; acciones: Acciones; alCerrar: () => void; alQuitar: () => void };

function ContenidoNoSeEntero({ t, titulo, ahora, acciones, alCerrar, alQuitar }: PropsContenido) {
  const zona = useRef<HTMLDivElement>(null);
  const aLaVista = useALaVista();
  const lectura = useLeerAlAbrir(() => acciones.leer({ avisoId: t.avisoId }), zona);
  const x = lectura.datos;
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ocupada = useRef(false);

  // Mientras tanto ella lo abrió, otra persona le avisó o la clase ya empezó.
  const yaNoHaceFalta = lectura.fallo?.mensaje === YA_NO_HACE_FALTA;
  const salir = useRef(() => {});
  useEffect(() => {
    salir.current = () => {
      avisarListo(YA_NO_HACE_FALTA);
      alQuitar();
    };
  });
  useEffect(() => {
    if (yaNoHaceFalta) salir.current();
  }, [yaNoHaceFalta]);

  const yaSeEntero = async () => {
    if (!x || ocupada.current) return;
    ocupada.current = true;
    setGuardando(true);
    setError(null); // Dos fallos seguidos con el mismo texto se vuelven a mecer y a anunciar.
    // Sin respuesta (null) no se dice que se guardó. Si sí, el siguiente intento da `hecho: false` y la tarjeta se va.
    const r = await esperar(acciones.enterada({ avisoId: t.avisoId }));
    if (r?.ok) {
      if (r.data.hecho) avisarListo('Listo.');
      return alQuitar(); // Sigue ocupada: mientras baja, el botón no cambia.
    }
    ocupada.current = false;
    const mensaje = r?.message ?? NETWORK_ERROR;
    if (!aLaVista.current) return void toast.error(r ? noSeGuardo(t.alumna.name, mensaje) : noSupimos(t.alumna.name));
    setGuardando(false);
    setError(mensaje);
  };

  const cerrar = (
    <Button variant="outline" onClick={alCerrar}>
      Cerrar
    </Button>
  );
  const paso = x && loQuePaso(x.que, x.clase);
  return (
    <div ref={zona} role="group" aria-label={titulo} tabIndex={-1} className="outline-none">
      <CuerpoHojaD33
        // 14 entre piezas en celular: con «Más grande» y un nombre largo, que los botones no queden en la orilla.
        className="max-lg:gap-3.5"
        boleto={
          x &&
          paso && (
            <BoletoClase
              dia={diaDeLaClase(x.clase.localDate, studioDate(ahora))}
              hora={x.clase.time}
              coach={x.clase.coach}
              cancelada={paso.cancelada}
              textoCancelada={paso.texto}
              detalle={
                <>
                  <span className="basis-full text-balance">{paso.texto}</span>
                  {/* El boleto ya dice con quién al lector, junto a la hora. */}
                  {paso.con && <span aria-hidden>{paso.con}</span>}
                </>
              }
            />
          )
        }
        apoyo={x ? [
                <Pie key="aviso" icono={<BellOff aria-hidden />}>
                  No le llegó el aviso por correo ni a su&nbsp;app.
                </Pie>,
              ] : undefined}
        error={error}
        botones={
          lectura.fallo && !yaNoHaceFalta ? (
            <BotonesHoja principal={cerrar} />
          ) : (
            <BotonesHoja
              principal={
                <Button loading={guardando} disabled={!x} onClick={yaSeEntero}>
                  Ya se enteró
                </Button>
              }
              secundario={cerrar}
            />
          )
        }
      >
        {x ? (
          <TelefonoDeHoja telefono={x.alumna.phone} nombre={x.alumna.name} />
        ) : (
          <LeyendoHoja lectura={yaNoHaceFalta ? { ...lectura, fallo: null } : lectura}>
            <Hueso alto={100} className="rounded-[1.5rem]" />
            <Hueso alto={72} className="rounded-[1.5rem] lg:min-h-[5.5rem]" />
            <Hueso alto={18} ancho="85%" className="mx-auto" />
          </LeyendoHoja>
        )}
      </CuerpoHojaD33>
    </div>
  );
}
