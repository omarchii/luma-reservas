'use client';

import { Cake, Calendar, Phone, Sparkle, Star, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import Link from 'next/link';
import { BoletoClase } from '@/components/panel/boleto-clase';
import { BotonesHoja, CuerpoHojaD33, HojaD33, Pie } from '@/components/panel/hoja-d33';
import { Button, buttonVariants } from '@/components/ui/button';
import type { Celebrar, SenaCelebrar } from '@/lib/equipo/inicio/celebrar';
import { hrefDeClase } from '@/lib/equipo/inicio/enlaces';
import type { Quien } from '@/lib/equipo/inicio/saludo';
import { ENTRADAS_ALUMNAS } from '@/lib/panel/entradas-alumnas';
import { ligasDeTelefono } from '@/lib/panel/telefono';
import type { PermissionKey } from '@/lib/permissions/catalog';
import { NO_VIENE, YA_TERMINO, queHacer, tituloDeHoja } from './celebrar-textos';
import { destinosDe } from './circulos';
import { TelefonoDeHoja } from './telefono-de-hoja';

/** Los íconos del dibujo: chispa, estrella y pastel (`CK`, p4-linea.js). */
export const ICONO_SENA: Record<SenaCelebrar, LucideIcon> = { primera: Sparkle, meta: Star, cumple: Cake };

/** A dónde llevan «Abrir su clase» y «Abrir su ficha»; null mientras esa pantalla no exista para esta persona: el botón no sale. */
export type DestinosDeHoja = { clase: typeof hrefDeClase | null; ficha: ((alumnaId: string) => string) | null };

/** La misma regla que «Hacer algo» (circulos.ts): se prenden solos cuando llega su pantalla. */
export function destinosDeHoja(permisos: readonly PermissionKey[]): DestinosDeHoja {
  const perms = new Set(permisos);
  return { clase: destinosDe(perms).clases ? hrefDeClase : null, ficha: perms.has('alumnas.ver') ? ENTRADAS_ALUMNAS.suFicha : null };
}

/**
 * Un renglón de apoyo (`Pie`) que solo va en un ancho: en celular (menos de 600) la hoja lleva uno como máximo (D-64), y en
 * tableta y computadora puede llevar dos. Escondido con `display:none`: tampoco lo lee el lector ni deja hueco.
 */
function Renglon({ solo, icono, children }: { solo?: 'celular' | 'grande'; icono: ReactNode; children: ReactNode }) {
  const pie = <Pie icono={icono}>{children}</Pie>;
  if (!solo) return pie;
  return <div className={solo === 'celular' ? 'min-[600px]:hidden' : 'max-[600px]:hidden'}>{pie}</div>;
}

type PropsContenido = { x: Celebrar; quien: Quien; permisos: readonly PermissionKey[]; destinos: DestinosDeHoja; alCerrar: () => void };

/**
 * La alumna que se tocó en «Para celebrar hoy» (spec, sección 6; `celeHoja`, p4-linea.js). No vuelve a pedir nada: todo
 * viene de la sección. `x` se queda mientras la hoja baja: quien la usa no lo borra al cerrar.
 */
export function HojaCelebrar({ open, onOpenChange, ...p }: Omit<PropsContenido, 'alCerrar'> & { open: boolean; onOpenChange: (open: boolean) => void }) {
  const Icono = ICONO_SENA[p.x.sena];
  return (
    <HojaD33
      open={open}
      onOpenChange={onOpenChange}
      icono={<Icono />}
      titulo={tituloDeHoja(p.x)}
      bajoTitulo={`${p.x.alumna.name} ${p.x.alumna.lastName}`.trim()}
      botones={null}
      // Un nombre de una sola palabra muy larga se parte en lugar de salirse.
      className="[&_h2]:wrap-anywhere"
    >
      <ContenidoCelebrar {...p} alCerrar={() => onOpenChange(false)} />
    </HojaD33>
  );
}

/**
 * Lo de adentro (se prueba sin navegador): si viene, el boleto de su clase; si no, su teléfono. Los renglones, como el
 * dibujo (p9-inicio.js:186-194): en celular uno como máximo; si su clase ya terminó, ninguno.
 */
export function ContenidoCelebrar({ x, quien, permisos, destinos, alCerrar }: PropsContenido) {
  const { clase, alumna, telefono } = x;
  const ligas = ligasDeTelefono(telefono);
  const abrir = clase
    ? destinos.clase && { href: destinos.clase(clase), texto: 'Abrir su clase' }
    : destinos.ficha && { href: destinos.ficha(alumna.id), texto: 'Abrir su ficha' };
  const cerrar = (
    <Button variant="outline" onClick={alCerrar}>
      Cerrar
    </Button>
  );
  const apoyo = queHacer(x).map(({ sena, texto, enCelular }) => {
    const Icono = ICONO_SENA[sena];
    return (
      <Renglon key={sena} solo={enCelular ? undefined : 'grande'} icono={<Icono aria-hidden />}>
        {texto}
      </Renglon>
    );
  });
  // Quien no viene solo llega con permiso para ver su teléfono (leerCelebrar); sin él no se dice que no tiene.
  const conTelefono = !clase && permisos.includes('alumnas.ver');
  if (conTelefono && ligas) {
    // Con un número incompleto no hay WhatsApp: solo queda llamar.
    apoyo.push(
      <Renglon key="no-viene" icono={<Calendar aria-hidden />}>
        {ligas.whatsapp ? NO_VIENE.porMensaje : NO_VIENE.llamale}
      </Renglon>,
    );
  } else if (conTelefono) {
    apoyo.push(
      <Renglon key="sin-celular-cel" solo="celular" icono={<Phone aria-hidden />}>
        {NO_VIENE.sinCelularEnCelular}
      </Renglon>,
      <Renglon key="sin-celular" solo="grande" icono={<Phone aria-hidden />}>
        {NO_VIENE.sinCelular}
      </Renglon>,
      <Renglon key="sin-clase" solo="grande" icono={<Calendar aria-hidden />}>
        {NO_VIENE.sinClase}
      </Renglon>,
    );
  }
  // El boleto ya dice con quién al lector, junto a la hora; «· ya terminó» sí lo lee, y no parte.
  const conQuien = quien === 'coach' ? <span>Tu clase</span> : <span aria-hidden>con {clase?.coach.short}</span>;
  return (
    <CuerpoHojaD33
      boleto={
        clase && (
          <BoletoClase
            dia="Hoy"
            hora={clase.time}
            coach={clase.coach}
            detalle={
              clase.terminada ? (
                <span>
                  {/* El espacio normal antes del \u00ab\u00b7\u00bb, para que al partir viaje con lo que sigue y no se quede pegado al nombre. */}
                  {conQuien} <span className="whitespace-nowrap">{YA_TERMINO.trim()}</span>
                </span>
              ) : (
                conQuien
              )
            }
          />
        )
      }
      apoyo={apoyo}
      botones={
        abrir ? (
          <BotonesHoja
            principal={
              <Link href={abrir.href} className={buttonVariants()}>
                {abrir.texto}
              </Link>
            }
            secundario={cerrar}
          />
        ) : (
          <BotonesHoja principal={cerrar} />
        )
      }
    >
      {conTelefono && ligas && <TelefonoDeHoja telefono={telefono} nombre={alumna.name} />}
    </CuerpoHojaD33>
  );
}
