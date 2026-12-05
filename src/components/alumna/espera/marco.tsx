'use client';

import { useRouter } from 'next/navigation';
import { useState, type ReactNode } from 'react';
import { horarioHref, useHorarioParam } from '@/components/alumna/horario/params';
import type { OfertaVista } from '@/lib/alumna/espera';
import { OfertaVentana, type FinalOferta } from './oferta';
import { claveOferta, enfocarTrasCerrar, recordarCerrada } from './oferta-aviso';
import { useHoraServidor } from './reloj';

/**
 * Lo que va encima en `/clase/[id]`, en **todas** sus ramas: la ventana «Se liberó tu lugar» (los dos anchos, G8) o lo
 * que toque (`children`: la hoja de la lista, Elegir lugar, «sin clases», la clase que ya no se puede reservar o ya no
 * existe). Como es siempre la misma pieza, el final de la ventana y «tomando» se quedan aunque la acción vuelva a pintar
 * la página y esta cambie de rama (con una sola alumna en la lista, el lugar queda libre: B3 y C10).
 */
export function EsperaMarco({ vista, ahora, date, children }: { vista: OfertaVista | null; ahora: string; date: string; children: ReactNode }) {
  const router = useRouter();
  const [coach] = useHorarioParam('coach');
  const [fija, setFija] = useState<{ o: OfertaVista; final: FinalOferta } | null>(null);
  const [yendo, setYendo] = useState<OfertaVista | null>(null);
  // Se va al horario (la ✕, «No lo quiero») o por una liga de la ventana: mientras llega la otra página no se pinta nada,
  // para que no asome la hoja de la rama que la acción ya volvió a pintar (Elegir lugar o «Esta clase está llena»).
  const [saliendo, setSaliendo] = useState(false);
  // La oferta que ya soltó o dejó: aunque la página tarde en volver a pintarse, no sale otra vez. Una nueva (otra hora) sí.
  const [dejada, setDejada] = useState<string | null>(null);
  const servidor = useHoraServidor(ahora, vista !== null || fija !== null);
  const vigente = vista && claveOferta(vista) !== dejada ? vista : null;
  const o = fija?.o ?? yendo ?? vigente;
  if (saliendo) return null;
  if (!o) return <>{children}</>;

  const horario = horarioHref(date, coach);
  const soltar = () => {
    setFija(null);
    setDejada(claveOferta(o));
  };
  return (
    <OfertaVentana
      key={claveOferta(o)}
      o={o}
      servidor={servidor}
      siguiente={null}
      total={1}
      final={fija?.final ?? null}
      setFinal={(final) => setFija({ o, final })}
      onCerrar={() => {
        // La ✕ (solo la ventana con reloj la tiene) no suelta nada y se recuerda (B4): al horario de ese día, donde queda
        // el renglón con su contador.
        recordarCerrada(o);
        setSaliendo(true);
        router.push(horario);
        enfocarTrasCerrar(claveOferta(o));
      }}
      onEsc={soltar}
      onSale={() => {
        // Una liga de la ventana ya lleva a donde va: sin final, se recuerda como la ✕.
        if (!fija) recordarCerrada(o);
        setSaliendo(true);
      }}
      onSuelta={() => {
        // «No lo quiero»: el aviso se va, de regreso al horario (C3), no a Elegir lugar del lugar que soltó.
        setSaliendo(true);
        router.replace(horario);
      }}
      onListo={soltar}
      onYendo={() => setYendo(o)}
    />
  );
}
