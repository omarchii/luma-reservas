'use client';

import { Pencil } from 'lucide-react';
import { useState, useTransition } from 'react';
import { avisarListo } from '@/components/panel/listo';
import { BotonesHoja, HojaD33 } from '@/components/panel/hoja-d33';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { describedBy } from '@/lib/aria-campo';
import { NETWORK_ERROR } from '@/lib/messages';
import { contadorDeNota, notaCambio } from '@/lib/panel/alumnas/secciones';
import { cn } from '@/lib/utils';
import { guardarNotaAlumnaAction } from './actions';
import { useContextoDeAlumnas, type PropsDeHoja } from './contexto';
import { siRedirige } from '@/lib/panel/sin-sesion';

/*
 * «Nota de Sofía» (spec 7; la hoja `nota` de `hojaFicha`, p2-linea.js:191-193). Hasta 280 letras contadas como el
 * servidor; pasada, no se deja guardar. Sin el renglón bajo el título (D-54). Nace en blanco en cada apertura (`vez`).
 * Nada de la nota va a `console`.
 */
export function HojaNota({ open, onOpenChange }: PropsDeHoja<'nota'>) {
  const { ficha } = useContextoDeAlumnas();
  const antes = ficha?.nota?.texto ?? null;
  const [texto, setTexto] = useState(antes ?? '');
  const [error, setError] = useState<string | null>(null);
  const [guardando, empezar] = useTransition();
  if (!ficha) return null;
  const studentId = ficha.alumna.id;
  const { pasada } = contadorDeNota(texto);
  const cerrar = () => onOpenChange(false);
  // Si tenía nota y la deja vacía, guardar la borra: el botón lo dice (apartados C, aprobado el 2026-12-12).
  const borra = !!antes && texto.trim() === '';

  const guardar = () => {
    if (pasada) return;
    // Sin cambios no se manda (el servidor anotaría «Cambió la nota» sin que cambiara).
    if (!notaCambio(antes, texto)) return cerrar();
    setError(null); // con cada intento: dos fallos seguidos con el mismo texto se vuelven a mecer y a anunciar
    empezar(async () => {
      let r: Awaited<ReturnType<typeof guardarNotaAlumnaAction>>;
      try {
        r = await guardarNotaAlumnaAction({ studentId, text: texto });
      } catch (e) {
        await siRedirige(e); // la sesión vencida no es falta de red (bloque 12)
        setError(NETWORK_ERROR);
        return;
      }
      if (!r.ok) {
        // «Es muy larga. Usa hasta 280 letras.» u otro: va solo, en el lugar del renglón de apoyo; lo escrito se queda.
        setError(r.message);
        return;
      }
      // La acción llama `revalidatePath`: la página vuelve a leer la ficha y la tarjeta enseña la nota nueva.
      avisarListo(r.data.text === null ? 'Listo. Se borró la nota.' : 'Listo. Se guardó la nota.');
      cerrar();
    });
  };

  return (
    <HojaD33
      open={open}
      onOpenChange={onOpenChange}
      icono={<Pencil />}
      titulo={`Nota de ${ficha.alumna.name}`}
      // Trae «Cancelar»: sin ✕ (D-67; `c-hoja`). Mientras guarda, ni ✕ ni «Cancelar».
      error={error}
      idError="nota-alumna-error"
      botones={
        <BotonesHoja
          principal={
            <Button loading={guardando} disabled={pasada} onClick={guardar}>
              {guardando ? 'Guardando…' : borra ? 'Borrar la nota' : 'Guardar la nota'}
            </Button>
          }
          // Mientras guarda, sin «Cancelar» (D-67; `c-hoja`, «Guardando»): ya no hay de qué arrepentirse.
          secundario={
            guardando ? undefined : (
              <Button variant="outline" onClick={cerrar}>
                Cancelar
              </Button>
            )
          }
        />
      }
    >
      <CampoNota
        texto={texto}
        alCambiar={(t) => {
          setTexto(t);
          setError(null);
        }}
        pie={!error}
        error={!!error}
      />
    </HojaD33>
  );
}

/**
 * El campo (b1-cp y b1-ar, p1-linea.css:55-58, 60): etiqueta de 13, el campo con el contador abajo a la derecha y el
 * renglón de quién la ve debajo (`pie`; con error no va, D-54). Sin `maxLength`: cuenta unidades de UTF-16 y el servidor
 * cuenta letras.
 */
export function CampoNota({ texto, alCambiar, pie, error }: { texto: string; alCambiar: (t: string) => void; pie: boolean; error: boolean }) {
  const c = contadorDeNota(texto);
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor="nota-alumna">Solo la ve el equipo</Label>
      <div className="relative">
        <Textarea
          id="nota-alumna"
          value={texto}
          onChange={(e) => alCambiar(e.target.value)}
          aria-invalid={c.pasada || error || undefined}
          aria-describedby={describedBy('nota-alumna-cuenta', pie && 'nota-alumna-pie', error && 'nota-alumna-error')}
          // Pasada (o con error): una sola línea en tierra (`.ta.mal`, linea.css:160 de lo apartado), sin el aro del foco
          // encima, que la volvía doble; el cursor sigue a la vista y el contador dice cuánto sobra.
          className="field-sizing-content min-h-[4.25rem] resize-none pt-3 pb-[1.625rem] leading-[1.4] aria-invalid:focus-visible:outline-none"
        />
        <span id="nota-alumna-cuenta" className={cn('pointer-events-none absolute right-3.5 bottom-2 text-[0.75rem] tabular-nums', c.pasada ? 'font-medium text-em' : 'text-muted-ink')}>
          {c.texto}
        </span>
      </div>
      {pie ? (
        <small id="nota-alumna-pie" className="text-[0.8125rem] text-muted-ink">
          Su coach la ve en su clase, para conocerla mejor.
        </small>
      ) : null}
    </div>
  );
}
