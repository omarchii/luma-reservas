'use client';

import { RefreshCw, TriangleAlert, User } from 'lucide-react';
import { useState } from 'react';
import { BotonesHoja, HojaD33, Pie } from '@/components/panel/hoja-d33';
import { Button } from '@/components/ui/button';
import { textosQuitar, type HojaQuitar } from './logica';

/**
 * Quitar un puesto (spec, «Quitar, si alguien lo tiene» y «Quitar, si nadie lo tiene»; bloque 5, `puesto` en «quitar» y
 * «quitarv», p5-cuentas.js:158-159): la hoja de D-33 con el ícono de aviso. Si al decir «Sí, quitarlo» alguien entró al
 * puesto, la misma hoja cambia a «Redes todavía tiene a 1 persona» sin cerrarse. El error va solo, en el lugar del renglón
 * de apoyo. «Sí, quitarlo» va en carbón, como el dibujo (lo mismo que contestó el usuario en la duda 18 de Hoy y Clases).
 */
export function HojaQuitarPuesto({
  hoja,
  quitando,
  error,
  puedeQuitar,
  alCerrar,
  alQuitar,
  alVerGente,
}: {
  hoja: HojaQuitar | null;
  quitando: boolean;
  error: string | null;
  puedeQuitar: boolean;
  alCerrar: () => void;
  alQuitar: () => void;
  alVerGente: () => void;
}) {
  // Al cerrarse, la hoja baja con lo último que decía (no se queda sin título a medio camino).
  const [ultima, setUltima] = useState(hoja);
  if (hoja && hoja !== ultima) setUltima(hoja);
  const h = hoja ?? ultima;
  if (!h) return null;
  const t = textosQuitar(h);
  const preguntar = h.tipo === 'preguntar';
  return (
    <HojaD33
      open={hoja !== null}
      onOpenChange={(abierta) => {
        if (!abierta && !quitando) alCerrar();
      }}
      icono={<TriangleAlert aria-hidden />}
      titulo={t.titulo}
      // Un nombre de 24 letras sin espacios se parte antes que salirse.
      className="[&_h2]:wrap-anywhere"
      // «Nadie lo tiene.» lleva la persona, como quién lo tiene; volver a crearlo, las flechas (p5-cuentas.js:158-159).
      apoyo={t.apoyo.map((texto, i) => (
        <Pie key={texto} icono={i === 0 ? <User aria-hidden /> : <RefreshCw aria-hidden />}>
          <span className="block text-left wrap-anywhere">{texto}</span>
        </Pie>
      ))}
      error={error}
      botones={
        <BotonesHoja
          principal={
            preguntar ? (
              <Button onClick={alQuitar} loading={quitando} disabled={!puedeQuitar}>
                {t.principal}
              </Button>
            ) : (
              // El nombre de la persona puede ser largo: el botón crece en renglones antes que salirse de la hoja.
              <Button onClick={alVerGente} className="h-auto min-h-12 max-w-full py-2.5 wrap-anywhere whitespace-normal">
                {t.principal}
              </Button>
            )
          }
          secundario={
            <Button variant="secondary" onClick={alCerrar} disabled={quitando}>
              {t.secundario}
            </Button>
          }
        />
      }
    />
  );
}
