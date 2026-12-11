'use client';

import { Clock, Minus, Plus, TriangleAlert, User } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { BotonesHoja, HojaD33, Pie } from '@/components/panel/hoja-d33';
import { avisarListo } from '@/components/panel/listo';
import { Button } from '@/components/ui/button';
import type { ReglaAjuste } from '@/lib/equipo/politicas';
import { intentar, loNuevo, textoDeFallo } from '@/lib/panel/ajustes-comun';
import { CAMBIA_PRIMERO, apoyoDe, bajoElNumero, preguntaDe, siguiente, sinCambiar, textoBoton, textoListo, valorTexto, type ReglaNumero } from '@/lib/panel/ajustes/politicas';
import { cambiarReglaAction } from '../actions';

/** − o + (`.b3-num .c-ib`, p3-linea.css:71-72): 44, blanco con línea marcada, letra 22; en la orilla, apagado a .35. */
function BotonPaso({ etiqueta, onClick, children }: { etiqueta: string; onClick: (() => void) | null; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-label={etiqueta}
      disabled={onClick === null}
      onClick={onClick ?? undefined}
      className="grid size-11 shrink-0 place-items-center rounded-full bg-surface text-[1.375rem] text-ink inset-ring inset-ring-line-2 outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink disabled:opacity-35 motion-safe:transition-transform motion-safe:ease-ui motion-safe:active:scale-[.94] [&>svg]:size-5"
    >
      {children}
    </button>
  );
}

/**
 * El error de la hoja, con el triángulo del dibujo (`b1err`, `ic('aviso')`; como el de Ícono). `HojaD33` pinta el suyo con
 * un círculo: aquí va en el lugar de los renglones de apoyo, solo (D-54), y se mece con cada error nuevo.
 */
export function apoyoOError(error: string | null, apoyo: ReactNode[]): ReactNode[] {
  if (!error) return apoyo;
  return [
    <p key={error} role="alert" className="mece flex items-start justify-center gap-2 self-center text-center text-[0.875rem] leading-[1.35] font-medium text-em">
      <TriangleAlert className="size-5 shrink-0" strokeWidth={1.8} aria-hidden />
      <span>{error}</span>
    </p>,
  ];
}

/**
 * La hoja de una regla de número (`numHoja`, p3-linea.js:59-66): − el valor en grande +, y el botón dice cómo va a quedar.
 * El «Listo» lleva «Deshacer» (`t3`, p3-linea.js:37 y 248). Un choque enseña lo de ahora (spec 9). «Cancela sin perder su
 * clase» se ve pero no se cambia (`sinCambiar`): «¿Desde cuándo vale?» y «Ya quedó guardado» aún no tienen dibujo.
 */
export function HojaRegla({ regla, open, onOpenChange }: { regla: ReglaNumero; open: boolean; onOpenChange: (o: boolean) => void }) {
  const [base, setBase] = useState(regla);
  const [valor, setValor] = useState(regla.valor);
  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);
  const cerrar = () => onOpenChange(false);

  async function guardar() {
    setGuardando(true);
    setError(null);
    const r = await intentar(() => cambiarReglaAction({ clave: base.clave, marca: base.marca, valor }));
    setGuardando(false);
    if (r?.ok) {
      const { antes, regla } = r.data;
      // «Deshacer»: lo de antes con la marca nueva, por la misma acción (como el interruptor).
      avisarListo(textoListo(r.data), () => cambiarReglaAction({ clave: regla.clave, valor: antes, marca: regla.marca }));
      return cerrar();
    }
    const nuevo = loNuevo<ReglaAjuste>(r);
    if (nuevo?.tipo === 'numero') setBase(nuevo);
    setError(textoDeFallo(r));
  }

  const fija = sinCambiar(base);
  const menos = fija ? null : siguiente(base, valor, -1);
  const mas = fija ? null : siguiente(base, valor, 1);
  const boton = textoBoton(base, valor);
  const ap = apoyoDe(base.clave);
  const cambiaA = (v: number) => {
    setValor(v);
    setError(null);
  };

  return (
    <HojaD33
      open={open}
      onOpenChange={onOpenChange}
      icono={<Clock />}
      titulo={preguntaDe(base)}
      apoyo={apoyoOError(error, ap ? [<Pie key="apoyo" icono={<User />}>{ap}</Pie>] : [])}
      botones={
        <BotonesHoja
          principal={
            boton === null ? (
              <Button disabled>{CAMBIA_PRIMERO}</Button>
            ) : (
              <Button loading={guardando} onClick={guardar}>
                {boton}
              </Button>
            )
          }
          secundario={
            <Button variant="secondary" onClick={cerrar}>
              No, dejarlo así
            </Button>
          }
        />
      }
    >
      {/* b3-num (p3-linea.css:67-70): 18 de espacio, el centro de 170, el valor 30/1.15 en serif y «Hoy: …» 14 secundaria.
          El centro mide lo que su valor (170 o más); a 390 un valor largo («Hasta 6 horas antes») parte en dos renglones: en
          uno no cabe sin taparse con − y + (el dibujo lo tapa). */}
      <div className="flex items-center justify-center gap-[1.125rem]">
        <BotonPaso etiqueta="Menos" onClick={menos === null ? null : () => cambiaA(menos)}>
          <Minus />
        </BotonPaso>
        <p aria-live="polite" className="flex min-w-[10.625rem] shrink flex-col items-center gap-0.5 text-center">
          <b className="font-heading text-[1.875rem] leading-[1.15] font-normal text-balance">{valorTexto(base, valor)}</b>
          <span className="text-sm whitespace-nowrap text-muted-ink">{bajoElNumero(base, valor)}</span>
        </p>
        <BotonPaso etiqueta="Más" onClick={mas === null ? null : () => cambiaA(mas)}>
          <Plus />
        </BotonPaso>
      </div>
    </HojaD33>
  );
}
