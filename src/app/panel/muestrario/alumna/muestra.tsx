'use client';

import { useMemo, useState, type ReactNode } from 'react';
import { CuerpoAlumnaClase, HojaAlumnaClase, type Accion } from '@/components/panel/hoja-alumna-clase';
import { Button } from '@/components/ui/button';
import type { AlumnaDeLaClase } from '@/lib/equipo/alumna-clase';
import type { ClaseEquipo } from '@/lib/equipo/dia';
import { ENTRADAS_ALUMNAS, type EntradasDeAlumnas } from '@/lib/panel/entradas-alumnas';
import type { EstadoLectura } from '@/lib/panel/lectura';
import type { PermissionKey } from '@/lib/permissions/catalog';

const nada = () => {};
/** «Su ficha» de mentira: no sale de aquí. */
const DE_PRUEBA: EntradasDeAlumnas = { ...ENTRADAS_ALUMNAS, suFicha: () => '/panel/muestrario/alumna' };

const COMPLETA: AlumnaDeLaClase = {
  reserva: { id: 'b1', status: 'reservada', reformer: { number: 3, label: '' } },
  alumna: { id: 's1', name: 'Ivonne', lastName: 'Cruz', image: null },
  telefono: '+52 998 214 5530',
  paquete: { name: 'Paquete de 8 clases', classes: 8, quedan: 6, expiresOn: '2026-12-20', vencido: false },
  salud: { lesion: 'Rodilla izquierda, sin peso en esa pierna cuando esté de pie', embarazo: true, emergencia: { nombre: 'María Fernanda Villavicencio', telefono: '+52 998 300 1166' } },
  notaAlumna: null,
  puede: { cancelar: 'a_tiempo', regresar: false, ficha: true },
};
/** Lo que ve una coach: sin teléfono. El Ilimitado va sin barra, y vencido. */
const ILIMITADO: AlumnaDeLaClase = { ...COMPLETA, telefono: null, salud: null, paquete: { name: 'Ilimitado mensual', classes: null, quedan: null, expiresOn: '2026-12-01', vencido: true } };
const DE_FUERA: AlumnaDeLaClase = { ...COMPLETA, telefono: '+1 305 555 0123', salud: null, paquete: { ...COMPLETA.paquete, quedan: 1 } };

const CASOS: [string, EstadoLectura<AlumnaDeLaClase>, Accion[]][] = [
  ['Con todo y los tres círculos', { tipo: 'lista', datos: COMPLETA }, ['cambiar', 'ficha', 'cancelar']],
  ['El Ilimitado vencido, sin teléfono', { tipo: 'lista', datos: ILIMITADO }, []],
  ['Un teléfono de otro país y un círculo', { tipo: 'lista', datos: DE_FUERA }, ['cancelar']],
  ['No se pudo leer', { tipo: 'error', mensaje: 'Algo salió mal. Intenta de nuevo en un momento.' }, []],
  ['Cargando', { tipo: 'cargando' }, []],
];

/** La alumna desde la clase: la hoja con una reserva de la semilla, y los estados que ahí no salen solos. */
export function MuestraAlumna({ clase, permisos, abierta: alAbrir }: { clase: ClaseEquipo | null; permisos: string[]; abierta: boolean }) {
  const [abierta, setAbierta] = useState(alAbrir);
  const conjunto = useMemo(() => new Set(permisos as PermissionKey[]), [permisos]);
  const reserva = clase?.lugares.find((l) => l.reserva && l.reserva.attendance !== 'llego')?.reserva;
  return (
    <>
      <h1 className="font-heading text-[1.75rem]">La alumna desde la clase</h1>
      {clase && reserva ? (
        <>
          <Button variant="outline" className="self-start" onClick={() => setAbierta(true)}>
            La alumna desde la clase
          </Button>
          <HojaAlumnaClase open={abierta} onOpenChange={setAbierta} clase={clase} reserva={reserva} permisos={conjunto} />
        </>
      ) : (
        <p>La semilla no tiene una clase con reservas en 8 días.</p>
      )}
      {CASOS.map(([titulo, lectura, acciones]) => (
        <Caso key={titulo} titulo={titulo}>
          <CuerpoAlumnaClase lectura={lectura} pila="Ivonne" acciones={acciones} entradas={DE_PRUEBA} alTocar={nada} alReintentar={nada} />
        </Caso>
      ))}
    </>
  );
}

/** Cada caso, con el ancho de adentro de la hoja en computadora (500 menos sus orillas). */
function Caso({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <section className="flex max-w-[27.25rem] flex-col gap-3">
      <h2 className="text-[0.9375rem] font-medium">{titulo}</h2>
      {children}
    </section>
  );
}
