'use client';

import { useState, type ReactNode } from 'react';
import { FiguraLugares, LeyendaLugares } from '@/components/panel/figura-lugares';
import type { ClaseEquipo } from '@/lib/equipo/dia';
import { lugaresDeClase, lugaresDeSemana, type EstadoLugar, type Lugar } from '@/lib/panel/lugares';

/** Lugares de mentira: una letra por estado y, si hace falta, quién los tiene. */
const ESTADOS: Record<string, EstadoLugar> = { '-': 'libre', o: 'ocupado', a: 'apartado', l: 'llego', f: 'falto' };
const deMentira = (estados: string, nombres: string[] = []): Lugar[] =>
  [...estados].map((e, i) => ({
    numero: i + 1,
    etiqueta: `Lugar ${i + 1}`,
    estado: ESTADOS[e],
    reformerId: `rf${i + 1}`,
    reservaId: null,
    alumna: e === '-' || e === 'a' ? null : (nombres[i] ?? null),
  }));

const CHICAS: [string, Lugar[], { pasada?: boolean; leyenda?: boolean }?][] = [
  ['Una clase que viene', lugaresDeSemana({ ocupados: 3, cupo: 5, faltaron: null, terminada: false })],
  ['Con un lugar apartado para la espera', deMentira('oooa-')],
  ['Con la lista a medias', deMentira('lfoo-')],
  ['Una clase que ya pasó', lugaresDeSemana({ ocupados: 4, cupo: 5, faltaron: 1, terminada: true }), { leyenda: true }],
  ['Una clase que ya pasó, sin reservas', lugaresDeSemana({ ocupados: 0, cupo: 5, faltaron: 0, terminada: true }), { pasada: true }],
];

const LARGOS = ['Maximiliana', 'María Fernanda', 'Guadalupe', 'Constanza', 'Ana Valentina', 'Montserrat'];

/** La figura de lugares en sus estados, para el navegador y las capturas. */
export function MuestraLugares({ clase }: { clase: ClaseEquipo | null }) {
  return (
    <>
      <h1 className="font-heading text-[1.75rem]">La figura de lugares</h1>
      {CHICAS.map(([titulo, lugares, mas]) => (
        <Caso key={titulo} titulo={titulo}>
          <FiguraLugares lugares={lugares} etiqueta={titulo} {...mas} />
        </Caso>
      ))}
      <Caso titulo="La leyenda sola">
        <LeyendaLugares />
      </Caso>
      {clase ? (
        <>
          <Caso titulo="Los lugares, solo para ver">
            <FiguraLugares lugares={lugaresDeClase(clase)} tamano="grande" etiqueta="Los lugares, solo para ver" />
          </Caso>
          <Caso titulo="Los cinco lugares">
            <ParaElegir etiqueta="Los cinco lugares" lugares={(elegido) => lugaresDeClase(clase, elegido)} />
          </Caso>
        </>
      ) : null}
      <Caso titulo="Con la lista empezada y un lugar apartado">
        <ParaElegir etiqueta="Con la lista empezada" lugares={conElegido(deMentira('lfoa-', LARGOS.slice(3)))} />
      </Caso>
      <Caso titulo="Con nombres largos">
        <ParaElegir etiqueta="Con nombres largos" lugares={conElegido(deMentira('oooo-', LARGOS))} />
      </Caso>
      <Caso titulo="Seis lugares">
        <ParaElegir etiqueta="Seis lugares" lugares={conElegido(deMentira('oo-o--', ['Camila', 'Renata', '', 'Valentina']))} />
      </Caso>
      <Caso titulo="Ocho lugares">
        <ParaElegir etiqueta="Ocho lugares" lugares={conElegido(deMentira('oooooo--', LARGOS))} />
      </Caso>
    </>
  );
}

/** Cada caso, en una columna de 500 como la de las hojas en computadora. */
function Caso({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <section className="flex max-w-[500px] flex-col gap-3">
      <h2 className="text-[0.9375rem] font-medium">{titulo}</h2>
      {children}
    </section>
  );
}

const conElegido =
  (lugares: Lugar[]) =>
  (elegido: string | null): Lugar[] =>
    lugares.map((l) => (l.estado === 'libre' && l.reformerId === elegido ? { ...l, estado: 'elegido' } : l));

function ParaElegir({ etiqueta, lugares }: { etiqueta: string; lugares: (elegido: string | null) => Lugar[] }) {
  const [elegido, setElegido] = useState<string | null>(null);
  return <FiguraLugares lugares={lugares(elegido)} tamano="grande" alElegir={(l) => setElegido(l.reformerId)} paraQuien="Ivonne" etiqueta={etiqueta} />;
}
