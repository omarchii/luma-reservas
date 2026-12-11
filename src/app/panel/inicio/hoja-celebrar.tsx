'use client';

import { Cake, Calendar, Sparkle, Star, type LucideIcon } from 'lucide-react';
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
import { tituloDeHoja } from './celebrar-textos';
import { destinosDe } from './circulos';
import { TelefonoDeHoja } from './telefono-de-hoja';

/** Los íconos del dibujo: chispa, estrella y pastel (`CK`, p4-linea.js). */
export const ICONO_SENA: Record<SenaCelebrar, LucideIcon> = { primera: Sparkle, meta: Star, cumple: Cake };
/** Qué hacer con ella si viene (`CPIE`, p4-linea.js). */
const QUE_HACER: Record<SenaCelebrar, string> = { primera: 'Recíbela y enséñale el reformer.', meta: 'Es una meta de Tu camino: felicítala.', cumple: 'Felicítala cuando llegue.' };

/** A dónde llevan «Abrir su clase» y «Abrir su ficha»; null mientras esa pantalla no exista para esta persona: el botón no sale. */
export type DestinosDeHoja = { clase: typeof hrefDeClase | null; ficha: ((alumnaId: string) => string) | null };

/** La misma regla que «Hacer algo» (circulos.ts): se prenden solos cuando llega su pantalla. */
export function destinosDeHoja(permisos: readonly PermissionKey[]): DestinosDeHoja {
  const perms = new Set(permisos);
  return { clase: destinosDe(perms).clases ? hrefDeClase : null, ficha: perms.has('alumnas.ver') ? ENTRADAS_ALUMNAS.suFicha : null };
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

/** Lo de adentro (se prueba sin navegador): si viene, el boleto de su clase; si no, su teléfono. */
export function ContenidoCelebrar({ x, quien, permisos, destinos, alCerrar }: PropsContenido) {
  const { clase, alumna, sena, telefono } = x;
  const Icono = ICONO_SENA[sena];
  const ligas = ligasDeTelefono(telefono);
  const abrir = clase
    ? destinos.clase && { href: destinos.clase(clase), texto: 'Abrir su clase' }
    : destinos.ficha && { href: destinos.ficha(alumna.id), texto: 'Abrir su ficha' };
  const cerrar = (
    <Button variant="outline" onClick={alCerrar}>
      Cerrar
    </Button>
  );
  const apoyo = clase ? (
    <Pie key="que-hacer" icono={<Icono aria-hidden />}>
      {QUE_HACER[sena]}
    </Pie>
  ) : ligas ? (
    // Con un número incompleto no hay WhatsApp: solo queda llamar. Sin teléfono, «No tenemos su celular» va solo.
    <Pie key="que-hacer" icono={<Calendar aria-hidden />}>
      Hoy no tiene clase: {ligas.whatsapp ? 'felicítala por mensaje' : 'llámale para felicitarla'}.
    </Pie>
  ) : null;
  return (
    <CuerpoHojaD33
      boleto={
        clase && (
          // El boleto ya dice con quién al lector, junto a la hora.
          <BoletoClase dia="Hoy" hora={clase.time} coach={clase.coach} detalle={quien === 'coach' ? 'Tu clase' : <span aria-hidden>con {clase.coach.short}</span>} />
        )
      }
      apoyo={apoyo ? [apoyo] : undefined}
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
      {!clase && permisos.includes('alumnas.ver') && <TelefonoDeHoja telefono={telefono} nombre={alumna.name} />}
    </CuerpoHojaD33>
  );
}
