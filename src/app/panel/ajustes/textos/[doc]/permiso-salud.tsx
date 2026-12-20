'use client';

import type { CSSProperties } from 'react';
import { AnchoPagina } from '@/components/kit/ancho-pagina';
import { PageHead } from '@/components/kit/page-head';
import { studioInstant } from '@/lib/booking/time';
import { longDate } from '@/lib/dates';
import type { TextoAjuste } from '@/lib/equipo/textos';
import { contenidoCon, hayCambios } from '@/lib/panel/textos-ajuste';
import { EditorTexto, useGuardarTexto } from './editor';
import { HojaQueTanto } from './hoja-que-tanto';

type Salud = Extract<TextoAjuste, { documento: 'permisoSalud' }>;

const orden = (n: number) => ({ '--i': n }) as CSSProperties;

/**
 * El Permiso de salud (bloque 14, parte D3: `p14dP` con `D.uno`, p14-d.js:171): un solo texto, sin lista de secciones ni
 * título de sección; la tarjeta del editor mide 720 como máximo, pegada a la izquierda (p14-d.css:31). Un cambio de fondo
 * deja el aviso en la campana de las alumnas que dieron el permiso (`guardarTexto`, «Actualizamos el permiso de tus datos
 * de salud»). «Última actualización» solo en celular y tableta, y solo cuando su versión es de un día (la de un cambio de
 * fondo): el permiso no guarda otra fecha (como su tarjeta, «Una frase» sin fecha hasta el primer cambio de fondo).
 */
export function PermisoSalud({ inicial }: { inicial: Salud }) {
  const g = useGuardarTexto(inicial);
  const texto = g.texto;
  const dia = /^\d{4}-\d{2}-\d{2}/.exec(texto.version)?.[0];
  return (
    <AnchoPagina className="flex flex-col gap-4 lg:gap-6">
      <div className="rise flex flex-col gap-4">
        <PageHead eyebrow="Textos legales" eyebrowPhoneOnly title={texto.titulo} />
        {dia ? <p className="-mt-2 text-sm text-muted-ink lg:hidden">Última actualización: {longDate(studioInstant(dia, '12:00'))}</p> : null}
      </div>
      <div className="rise ventana:max-w-[45rem]" style={orden(1)}>
        <EditorTexto
          key={`${texto.marca}:${g.vista}`}
          conTitulo={false}
          cuerpoInicial={texto.texto}
          hayCambios={(t, c) => hayCambios(texto, null, t, c)}
          guardando={g.guardando}
          error={g.error}
          choque={g.choque}
          onGuardar={(t, c) => g.pedir(contenidoCon(texto, null, t, c))}
          onGuardarMio={(t, c) => g.guardarMio((b) => contenidoCon(b, null, t, c))}
          onVerGuardado={g.verGuardado}
        />
      </div>
      <HojaQueTanto open={g.hoja} onOpenChange={g.setHoja} documento="permisoSalud" bajoTitulo={texto.titulo} tipo={g.tipo} onTipo={g.setTipo} onGuardar={g.guardar} />
    </AnchoPagina>
  );
}
