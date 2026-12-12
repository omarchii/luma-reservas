'use client';

import { useState, useTransition } from 'react';
import { cambiarPaqueteAction, paquetesAction } from '@/app/panel/ajustes/actions';
import { Button } from '@/components/ui/button';
import { formatMXN } from '@/lib/formato-dinero';

/** Solo pruebas (tarea 4): Ajustes › Paquetes cambia el precio de «16 clases» mientras alguien vende (spec 8.5). */
const NOMBRE = '16 clases';
const DE_SIEMPRE = 265000; // src/lib/booking/seed-data.ts:31
const SUBIDO = 275000;

export function MuestraPrecio() {
  const [texto, setTexto] = useState('');
  const [yendo, empezar] = useTransition();
  const poner = (precioCents: number) =>
    empezar(async () => {
      const l = await paquetesAction();
      const p = l.ok ? l.data.paquetes.find((x) => x.nombre === NOMBRE) : undefined;
      if (!p) {
        setTexto(l.ok ? `No está «${NOMBRE}».` : l.message);
        return;
      }
      const r = await cambiarPaqueteAction({ id: p.id, marca: p.marca, nombre: p.nombre, subtitulo: p.subtitulo, precioCents, clases: p.clases, vigenciaDias: p.vigenciaDias, recomendado: p.recomendado });
      setTexto(r.ok ? `Ahora cuesta ${formatMXN(precioCents)}` : r.message);
    });
  return (
    <section className="flex max-w-[31.25rem] flex-col gap-4">
      <h1 className="font-heading text-[1.75rem]">El precio que cambia</h1>
      <Button onClick={() => poner(SUBIDO)} disabled={yendo}>Subir el precio de 16 clases</Button>
      <Button variant="outline" onClick={() => poner(DE_SIEMPRE)} disabled={yendo}>Regresar el precio de 16 clases</Button>
      <p role="status">{texto}</p>
    </section>
  );
}
