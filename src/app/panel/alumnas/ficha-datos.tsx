'use client';

import { Cake, HeartPulse, Mail, MessageCircle, Pencil, Phone, TriangleAlert, UserRound } from 'lucide-react';
import type { ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import type { Ficha } from '@/lib/equipo/ficha';
import { renglonesDeSalud } from '@/lib/panel/alumnas/ficha';
import { cumpleanos } from '@/lib/panel/alumnas/secciones';
import { ligasDeTelefono } from '@/lib/panel/telefono';
import { displayPhone } from '@/lib/phone';
import { useHojasDeAlumnas } from './contexto';

/*
 * «Sus datos» (spec 7; `dato` y `secDatos`, p2-linea.js:162-170): celular con llamar y WhatsApp, correo, cumpleaños
 * y, si llega (`salud.ver_todas`), lo de salud. «Corregir sus datos» con `alumnas.datos`.
 */
export function FichaDatos({ ficha }: { ficha: Ficha }) {
  const { abrir } = useHojasDeAlumnas();
  return <CuerpoDatos ficha={ficha} alCorregir={() => abrir({ tipo: 'datos' })} />;
}

// b2-dt-a .c-ib (p2-linea.css:159-161; libre-c.css:26-27): 40 a la vista con línea fina, ícono de 20; 44 para el dedo.
// Las ligas y sus nombres son los de `TelefonoConLigas` (A7), que no se usa porque pinta otro renglón (decisión 11).
const REDONDO =
  "relative grid size-10 place-items-center rounded-full bg-surface text-ink shadow-[inset_0_0_0_1px_var(--line)] outline-none after:absolute after:-inset-0.5 after:content-[''] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--em) motion-safe:transition-transform motion-safe:active:scale-[.94] lg:hover:text-em [&>svg]:size-5";

export function CuerpoDatos({ ficha, alCorregir }: { ficha: Pick<Ficha, 'alumna' | 'salud' | 'puede'>; alCorregir: () => void }) {
  const a = ficha.alumna;
  const ligas = ligasDeTelefono(a.phone);
  return (
    <div className="flex flex-col">
      <ul className="flex flex-col divide-y divide-line">
        <Dato
          icono={<Phone />}
          etiqueta="Celular"
          valor={a.phone ? displayPhone(a.phone) : 'Sin celular'}
          lado={
            ligas ? (
              <span className="flex shrink-0 gap-2">
                <a href={ligas.llamar} aria-label={`Llamarle a ${a.name}`} className={REDONDO}>
                  <Phone strokeWidth={1.8} aria-hidden />
                </a>
                {ligas.whatsapp ? (
                  <a href={ligas.whatsapp} target="_blank" rel="noreferrer" aria-label={`Escribirle a ${a.name} por WhatsApp`} className={REDONDO}>
                    <MessageCircle strokeWidth={1.8} aria-hidden />
                  </a>
                ) : null}
              </span>
            ) : null
          }
        />
        <Dato icono={<Mail />} etiqueta="Correo" valor={a.email} />
        {a.birthDate ? (
          <Dato icono={<Cake />} etiqueta="Cumpleaños" valor={cumpleanos(a.birthDate)} />
        ) : (
          // Quien no ha contestado sus datos: como el dibujo (`aviso`, p2-linea.js:170), sin «Recordárselo» (falta el aviso
          // en el servidor; el usuario, 2026-12-12).
          <Dato icono={<TriangleAlert />} etiqueta="Sus datos" valor="Aún no los contesta" />
        )}
        {/* Fuera de la rama del cumpleaños, a propósito: la salud se ve siempre que exista, aunque le falten sus datos
            (decidido por el usuario, 2026-12-12). Solo llega con `salud.ver_todas` (lo filtra el servidor). */}
        {renglonesDeSalud(ficha.salud).map((r) => (
          <Dato key={r.etiqueta} icono={r.etiqueta === 'Algo que cuidar' ? <HeartPulse /> : <UserRound />} etiqueta={r.etiqueta} valor={r.valor} />
        ))}
      </ul>
      {ficha.puede.datos ? (
        <Button variant="link" aria-haspopup="dialog" onClick={alCorregir} className="-mb-1.5 self-start">
          <Pencil className="size-[1.125rem]" strokeWidth={1.8} aria-hidden />
          Corregir sus datos
        </Button>
      ) : null}
    </div>
  );
}

/** Un renglón (b2-dt, p2-linea.css:154-158): ícono de 18 en tierra, la etiqueta chica arriba y el dato abajo. */
function Dato({ icono, etiqueta, valor, lado }: { icono: ReactNode; etiqueta: string; valor: string; lado?: ReactNode }) {
  return (
    <li className="flex min-h-[3.75rem] items-center gap-3 py-2">
      <span aria-hidden className="shrink-0 text-em [&>svg]:size-[1.125rem] [&>svg]:stroke-[1.8]">
        {icono}
      </span>
      <span className="flex min-w-0 flex-1 flex-col leading-[1.3]">
        <span className="text-[0.8125rem] text-muted-ink">{etiqueta}</span>
        <b className="text-[0.9375rem] font-medium [overflow-wrap:anywhere]">{valor}</b>
      </span>
      {lado}
    </li>
  );
}
