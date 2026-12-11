'use client';

import { MessageSquare, Pencil, Plus, Ticket, TriangleAlert, Users } from 'lucide-react';
import { useId, useRef, useState, type FormEvent, type Ref } from 'react';
import { BotonesHoja, HojaD33, NumeroGrande, NumerosGrandes, Pie } from '@/components/panel/hoja-d33';
import { avisarListo } from '@/components/panel/listo';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type { ActionResult } from '@/lib/action-result';
import type { ChoqueSacar, ReformerVista, ReformersVista } from '@/lib/equipo/reformers';
import { describedBy } from '@/lib/aria-campo';
import { intentar, loNuevo, textoDeFallo } from '@/lib/panel/ajustes-comun';
import { agregarReformerAction, cambiarReformerAction, previaSacarAction, sacarDeUsoAction } from '../actions';
import {
  EJEMPLO_LUGAR,
  TEXTO_LISTO_NOMBRE,
  apoyoAlAgregar,
  apoyoAlSacar,
  botonNombre,
  conMayuscula,
  errorAlSacar,
  lugaresEtiqueta,
  lugaresSin,
  reservasEtiqueta,
  textoListoFuera,
  textoListoNuevo,
} from './logica';

type Comun = { open: boolean; onOpenChange: (open: boolean) => void; alChocar: (actual: ReformersVista) => void };

/**
 * Lo que las tres hojas hacen igual al guardar. `visto` es lo que la hoja pinta: se queda fijo desde que se guarda hasta
 * que termina de bajar, porque la página ya trae lo nuevo y la hoja cambiaría de título o de números mientras se va
 * (`HojaD33` no congela lo que recibe). Si falla, vuelve a seguir a la página: con un choque, lo de ahora.
 */
function useGuardar<V>(deAhora: V, { onOpenChange, alChocar }: Pick<Comun, 'onOpenChange' | 'alChocar'>) {
  const [fijo, setFijo] = useState<{ v: V } | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [fallo, setFallo] = useState<{ mensaje: string; campo: boolean } | null>(null);
  const campo = useRef<HTMLInputElement>(null);
  const idError = useId();

  async function guardar<T>(accion: () => Promise<ActionResult<T>>, textoListo: (data: T) => string) {
    if (guardando) return;
    setFijo({ v: deAhora });
    setGuardando(true);
    setFallo(null);
    const res = await intentar(accion);
    setGuardando(false);
    if (res?.ok) {
      onOpenChange(false);
      avisarListo(textoListo(res.data));
      return;
    }
    const nuevo = loNuevo<ReformersVista>(res);
    if (nuevo) alChocar(nuevo);
    setFijo(null);
    const delCampo = res?.field === 'label';
    setFallo({ mensaje: textoDeFallo(res), campo: delCampo });
    if (delCampo) campo.current?.focus();
  }

  return {
    visto: fijo ? fijo.v : deAhora,
    guardando,
    fallo,
    quitarFallo: () => setFallo(null),
    guardar,
    /** Para el único campo de la hoja: a dónde va el foco (al abrir y si falla) y el renglón de su error. */
    campo,
    idError,
    // Mientras guarda no se cierra: si falla, el error se ve.
    alCerrar: (o: boolean) => {
      if (o || !guardando) onOpenChange(o);
    },
  };
}

/** Dónde está, con su etiqueta encima (c-cp, libre-c.css:111-116). Va en un formulario: con Enter también se guarda. */
function CampoLugar({
  ref,
  form,
  etiqueta,
  valor,
  onCambio,
  onEnviar,
  error,
  placeholder,
}: {
  ref: Ref<HTMLInputElement>;
  form: string;
  etiqueta: string;
  valor: string;
  onCambio: (v: string) => void;
  onEnviar: () => void;
  /** El id del renglón del error, si lo que falló es este campo. */
  error: string | false;
  placeholder?: string;
}) {
  const id = useId();
  return (
    <form
      id={form}
      noValidate
      onSubmit={(e: FormEvent) => {
        e.preventDefault();
        onEnviar();
      }}
      className="flex flex-col gap-1.5"
    >
      <Label htmlFor={id}>{etiqueta}</Label>
      <Input
        ref={ref}
        id={id}
        value={valor}
        onChange={(e) => onCambio(e.target.value)}
        aria-invalid={!!error || undefined}
        aria-describedby={describedBy(error)}
        placeholder={placeholder}
        autoComplete="off"
      />
    </form>
  );
}

/** Los dos botones de cada hoja. `form`: el principal envía ese formulario en vez de llamar a `onGuardar`. */
function Botones({ texto, apagado = false, guardando, form, onGuardar, dejarlo, onDejarlo }: { texto: string; apagado?: boolean; guardando: boolean; form?: string; onGuardar?: () => void; dejarlo: string; onDejarlo: () => void }) {
  return (
    <BotonesHoja
      principal={
        <Button type={form ? 'submit' : 'button'} form={form} onClick={onGuardar} disabled={apagado} loading={guardando}>
          {guardando ? 'Guardando…' : texto}
        </Button>
      }
      secundario={
        <Button variant="secondary" onClick={onDejarlo} disabled={guardando}>
          {dejarlo}
        </Button>
      }
    />
  );
}

/** «¿Dónde está el reformer 4?» (p3-linea.js:151-153). */
export function HojaNombre({ reformer, open, onOpenChange, alChocar }: Comun & { reformer: ReformerVista }) {
  const form = useId();
  const [valor, setValor] = useState(reformer.label);
  const { visto: r, guardando, fallo, quitarFallo, guardar, campo, idError, alCerrar } = useGuardar(reformer, { onOpenChange, alChocar });
  const boton = botonNombre(r.label, valor);

  return (
    <HojaD33
      open={open}
      onOpenChange={alCerrar}
      icono={<Pencil />}
      titulo={`¿Dónde está el reformer ${r.number}?`}
      error={fallo?.mensaje ?? null}
      idError={idError}
      initialFocus={campo}
      botones={<Botones form={form} texto={boton.texto} apagado={boton.apagado} guardando={guardando} dejarlo="No, dejarlo así" onDejarlo={() => onOpenChange(false)} />}
    >
      <CampoLugar
        ref={campo}
        form={form}
        etiqueta="Así se le dice a la alumna"
        valor={valor}
        onCambio={(v) => {
          setValor(v);
          quitarFallo();
        }}
        onEnviar={() => guardar(() => cambiarReformerAction({ reformerId: r.id, label: valor, marca: r.marca }), () => TEXTO_LISTO_NOMBRE)}
        error={!!fallo?.campo && idError}
      />
    </HojaD33>
  );
}

/**
 * Mientras llega el dibujo de la hoja nueva (tareas 6 y 7 del plan del reformer): al confirmar pide la vista previa y
 * manda su `visto`. Si ya no hay nada que sacar (`fuera` o `unico`), manda uno que no coincide y el servidor responde con
 * su choque. Un choque trae `{ vista, previa }`: a la hoja de hoy solo le sirve la lista, como antes.
 */
async function sacarConVisto(reformerId: string) {
  const p = await previaSacarAction({ reformerId });
  if (!p.ok) return p;
  const r = await sacarDeUsoAction({ reformerId, visto: p.data.estado === 'lista' ? p.data.visto : '-' });
  if (!r.ok && r.code === 'conflict' && r.actual !== undefined) return { ...r, actual: (r.actual as ChoqueSacar).vista };
  return r;
}

/** «¿Sacar de uso el reformer 4?» (p3-linea.js:154-156): primero pregunta (spec 9). */
export function HojaSacar({ reformer, vista, open, onOpenChange, alChocar }: Comun & { reformer: ReformerVista; vista: ReformersVista }) {
  const { visto, guardando, fallo, guardar, alCerrar } = useGuardar({ r: reformer, vista }, { onOpenChange, alChocar });
  const { r } = visto;
  const ultimo = errorAlSacar(visto.vista, r);
  const quedan = lugaresSin(visto.vista, r);

  return (
    <HojaD33
      open={open}
      onOpenChange={alCerrar}
      icono={<TriangleAlert />}
      titulo={`¿Sacar de uso el reformer ${r.number}?`}
      bajoTitulo={`${conMayuscula(r.label)}.`}
      apoyo={apoyoAlSacar(r).map((t) => (
        <Pie key={t} icono={<MessageSquare />}>
          {t}
        </Pie>
      ))}
      error={fallo?.mensaje ?? ultimo}
      botones={
        <Botones
          texto="Sí, sacarlo de uso"
          // `!r.inUse`: otra persona ya lo sacó mientras se veía; no queda nada que sacar.
          apagado={!!ultimo || !r.inUse}
          guardando={guardando}
          onGuardar={() => guardar(() => sacarConVisto(r.id), (f) => textoListoFuera(r.number, f))}
          dejarlo="No, dejarlo en uso"
          onDejarlo={() => onOpenChange(false)}
        />
      }
    >
      <NumerosGrandes>
        <NumeroGrande valor={r.reservas} etiqueta={reservasEtiqueta(r.reservas)} icono={<Ticket />} />
        <NumeroGrande valor={quedan} etiqueta={lugaresEtiqueta(quedan)} icono={<Users />} />
      </NumerosGrandes>
    </HojaD33>
  );
}

/**
 * «Reformer 6» (p3-linea.js:160-161): el número es el que sigue (`siguiente` de la 2b). Si otra persona agregó uno
 * mientras, choca y la hoja pasa al número de ahora, con lo escrito en su lugar.
 */
export function HojaNuevo({ vista, open, onOpenChange, alChocar }: Comun & { vista: ReformersVista }) {
  const form = useId();
  const [valor, setValor] = useState('');
  const { visto, guardando, fallo, quitarFallo, guardar, campo, idError, alCerrar } = useGuardar(vista, { onOpenChange, alChocar });
  const n = visto.siguiente;

  return (
    <HojaD33
      open={open}
      onOpenChange={alCerrar}
      icono={<Plus />}
      titulo={`Reformer ${n}`}
      bajoTitulo="Un lugar más en el salón."
      bajoTituloSoloPc
      apoyo={apoyoAlAgregar(visto).map((t) => (
        <Pie key={t} icono={<Users />}>
          {t}
        </Pie>
      ))}
      error={fallo?.mensaje ?? null}
      idError={idError}
      initialFocus={campo}
      botones={<Botones form={form} texto={`Agregar el reformer ${n}`} guardando={guardando} dejarlo="No, dejarlo así" onDejarlo={() => onOpenChange(false)} />}
    >
      <CampoLugar
        ref={campo}
        form={form}
        etiqueta="Dónde está (así se le dice a la alumna)"
        valor={valor}
        onCambio={(v) => {
          setValor(v);
          quitarFallo();
        }}
        onEnviar={() => guardar(() => agregarReformerAction({ label: valor, numero: n }), () => textoListoNuevo(visto.enUso + 1, visto.reformers.length - visto.enUso))}
        error={!!fallo?.campo && idError}
        placeholder={EJEMPLO_LUGAR}
      />
    </HojaD33>
  );
}
