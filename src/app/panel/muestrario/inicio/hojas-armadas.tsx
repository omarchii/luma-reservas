'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import type { NoSeEntero } from '@/lib/equipo/inicio/no-se-entero';
import type { PausaPorContestar } from '@/lib/equipo/pausas';
import { HojaNoSeEntero, type TarjetaNoSeEntero } from '../../inicio/hoja-no-se-entero';
import { HojaPausa, type TarjetaPausa } from '../../inicio/hoja-pausa';

/** Miércoles 9 de diciembre de 2026, 8:52 en Cancún: el día del dibujo. */
const AHORA = new Date('2026-12-09T13:52:00Z');
const enUnRato = <T,>(x: T) => new Promise<T>((ok) => setTimeout(() => ok(x), 250));

type Pausa = { nombre: string; p: PausaPorContestar };
const pausa = ({ nombre = 'Mariana', ...mas }: Partial<PausaPorContestar> & { nombre?: string }): Pausa => ({
  nombre,
  p: {
    reason: 'otro', reasonNote: 'Salgo de viaje de trabajo y regreso el 22.', createdAt: new Date('2026-12-09T02:40:00Z'), package: { name: '16 clases', expiresOn: '2027-01-04' },
    from: '2026-12-14', to: '2026-12-21', dias: 8, alAceptar: { from: '2026-12-14', to: '2026-12-21', dias: 8, venceria: '2027-01-12', regresan: 2 }, noSePuede: null, ...mas,
  },
});

/** Los casos que no están en la semilla. El primero es el del dibujo (p15 y p16). */
const PAUSAS: Record<string, Pausa> = {
  'Dos clases regresan': pausa({}),
  'La pausa guardando': pausa({}),
  'Ya empezó': pausa({
    reason: 'enfermedad', reasonNote: null, from: '2026-12-07', to: '2026-12-15', dias: 9, createdAt: new Date('2026-12-06T18:00:00Z'),
    package: { name: 'Ilimitado', expiresOn: '2026-12-28' },
    alAceptar: { from: '2026-12-09', to: '2026-12-15', dias: 7, venceria: '2027-01-04', regresan: 1 },
  }),
  'Ya no se puede': pausa({ alAceptar: null, noSePuede: 'Ese paquete ya usó su pausa.' }),
  // Los tres motivos sin nota: el motivo sale siempre en la hoja (bloque 9, elección 2).
  'Por enfermedad': pausa({ reason: 'enfermedad', reasonNote: null }),
  'Por otro motivo': pausa({ reason: 'otro', reasonNote: null }),
  'Todo muy largo': pausa({
    nombre: 'María Guadalupe Montserrat', reasonNote: 'Me voy a cuidar a mi mamá a Mérida porque la operan el lunes y no sé si regreso antes de Navidad; en cuanto sepa les aviso, muchas gracias a todas',
    package: { name: 'Paquete navideño de 24 clases con invitada', expiresOn: '2026-12-28' },
    from: '2026-12-22', to: '2027-01-05', dias: 15, alAceptar: { from: '2026-12-22', to: '2027-01-05', dias: 15, venceria: '2027-01-12', regresan: 12 },
  }),
};

type Suya = { que: NoSeEntero['que']; phone?: string | null; nombre?: string; apellido?: string; coach?: string; foto?: string | null; movidaDe?: string | null; localDate?: string };
const aviso = ({ que, phone = '+52 998 333 4444', nombre = 'Natalia', apellido = 'Prueba', coach = 'Mary Tere', foto = null, movidaDe = null, localDate = '2026-12-09' }: Suya): NoSeEntero => ({
  avisoId: 'a1', que, alumna: { id: 's1', name: nombre, lastName: apellido, phone },
  clase: { id: 'c1', localDate, time: '19:00', startsAt: AHORA, coach: { id: 'm1', name: coach, short: coach, first: coach, photo: foto }, movidaDe },
});
/** La escena del dibujo (bloque 9): Natalia Burgos, hoy, con Mary Tere y su foto. */
const DEL_DIBUJO: Suya = { que: 'clase_cancelada', apellido: 'Burgos', foto: '/reservas/estudio-arcos.webp' };
/** Para retratar «Guardando» con la escena del dibujo: al contestar, la respuesta no llega nunca. */
const SE_QUEDA = new Set(['La pausa guardando', 'El aviso guardando']);
const nunca = () => new Promise<never>(() => {});
const AVISOS: Record<string, NoSeEntero> = {
  'Se canceló la clase': aviso({ que: 'clase_cancelada' }),
  'Cambió la hora': aviso({ que: 'clase_movida', movidaDe: '18:00', localDate: '2026-12-10' }),
  'Cambió la coach': aviso({ que: 'coach_cambiada' }),
  'Cambió su lugar': aviso({ que: 'lugar_cambiado' }),
  'Se canceló su reserva': aviso({ que: 'reserva_cancelada', nombre: 'María Guadalupe Montserrat', coach: 'María Fernanda' }),
  'Sin celular': aviso({ que: 'clase_cancelada', phone: null }),
  'Como el dibujo': aviso(DEL_DIBUJO),
  'El aviso guardando': aviso(DEL_DIBUJO),
};

/** Las hojas de «Te esperan» con datos armados: un botón por caso. Contestar no guarda nada. */
export function HojasArmadas() {
  const [p, setP] = useState<TarjetaPausa | null>(null);
  const [n, setN] = useState<TarjetaNoSeEntero | null>(null);
  const [caso, setCaso] = useState('');
  const abrirPausa = (c: string) => {
    const { nombre, p } = PAUSAS[c];
    setCaso(c);
    setP({ tipo: 'pausa', id: 'p1', createdAt: p.createdAt, alumna: { name: nombre, lastName: 'Prueba' }, desde: p.from, hasta: p.to, reason: null });
  };
  const abrirAviso = (c: string) => {
    const { avisoId, que, alumna, clase } = AVISOS[c];
    setCaso(c);
    setN({ tipo: 'no_se_entero', avisoId, que, startsAt: clase.startsAt, alumna, clase });
  };
  const boton = (c: string, abrir: (c: string) => void) => (
    <Button key={c} variant="outline" onClick={() => abrir(c)}>
      {c}
    </Button>
  );
  return (
    <div className="flex flex-wrap gap-2">
      {Object.keys(PAUSAS).map((c) => boton(c, abrirPausa))}
      {Object.keys(AVISOS).map((c) => boton(c, abrirAviso))}
      <HojaPausa
        tarjeta={p}
        conApellido={false}
        ahora={AHORA}
        alCerrar={() => setP(null)}
        alQuitar={() => setP(null)}
        acciones={{
          leer: () => enUnRato({ ok: true, data: PAUSAS[caso].p }),
          contestar: ({ accept }) => SE_QUEDA.has(caso) ? nunca() : enUnRato({ ok: true, data: accept ? { status: 'aceptada', regresaron: PAUSAS[caso].p.alAceptar?.regresan ?? 0 } : { status: 'no_aceptada' } }),
        }}
      />
      <HojaNoSeEntero
        tarjeta={n}
        conApellido={false}
        ahora={AHORA}
        alCerrar={() => setN(null)}
        alQuitar={() => setN(null)}
        acciones={{ leer: () => enUnRato({ ok: true, data: AVISOS[caso] }), enterada: () => (SE_QUEDA.has(caso) ? nunca() : enUnRato({ ok: true, data: { hecho: true } })) }}
      />
    </div>
  );
}
