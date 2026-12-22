'use client';

import { ArrowRight, CircleX, MessageSquare, Pencil, Plus, RefreshCw, Ticket, TriangleAlert, Users } from 'lucide-react';
import { useId, useRef, useState, type FormEvent, type ReactNode, type Ref } from 'react';
import { BotonesHoja, HojaD33, NumeroGrande, NumerosGrandes, Pie } from '@/components/panel/hoja-d33';
import { avisarListo } from '@/components/panel/listo';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type { ActionResult } from '@/lib/action-result';
import type { ChoqueSacar, PreviaSacar, ReformerVista, ReformersVista } from '@/lib/equipo/reformers';
import { describedBy } from '@/lib/aria-campo';
import { intentar, loNuevo, textoDeFallo } from '@/lib/panel/ajustes-comun';
import { agregarReformerAction, cambiarReformerAction, sacarDeUsoAction, volverAUsarAction } from '../actions';
import { ListaNoCabe } from './lista-no-cabe';
import {
  EJEMPLO_LUGAR,
  TEXTO_LISTO_NOMBRE,
  apoyoAlAgregar,
  botonNombre,
  conMayuscula,
  estadoHojaSacar,
  sePuedeDeshacer,
  textoDelCambio,
  textoListoFuera,
  textoListoNuevo,
  type IconoApoyo,
  type IconoNumero,
} from './logica';

type Comun = { open: boolean; onOpenChange: (open: boolean) => void; alChocar: (actual: ReformersVista) => void };

/**
 * Un choque que no trae solo la lista (`ChoqueSacar`): de él sale la lista de ahora y el texto que va en la hoja (`null`:
 * ninguno, lo dice la hoja misma). `antes` es lo que la hoja pintaba al guardar.
 */
type TraducirChoque<V> = (actual: unknown, mensaje: string, antes: V) => { vista: ReformersVista; mensaje: string | null };

/**
 * Lo que las tres hojas hacen igual al guardar. `visto` es lo que la hoja pinta: se queda fijo desde que se guarda hasta
 * que termina de bajar, porque la página ya trae lo nuevo y la hoja cambiaría de título o de números mientras se va
 * (`HojaD33` no congela lo que recibe). Si falla, vuelve a seguir a la página: con un choque, lo de ahora.
 */
function useGuardar<V>(deAhora: V, { onOpenChange, alChocar, traducirChoque }: Pick<Comun, 'onOpenChange' | 'alChocar'> & { traducirChoque?: TraducirChoque<V> }) {
  const [fijo, setFijo] = useState<{ v: V } | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [fallo, setFallo] = useState<{ mensaje: string; campo: boolean } | null>(null);
  const campo = useRef<HTMLInputElement>(null);
  const idError = useId();

  /** `deshacer`: si devuelve algo, el «Listo» lleva «Deshacer» y lo corre. */
  async function guardar<T>(accion: () => Promise<ActionResult<T>>, textoListo: (data: T) => string, deshacer?: (data: T) => (() => Promise<ActionResult<unknown>>) | undefined) {
    if (guardando) return;
    const antes = deAhora;
    setFijo({ v: antes });
    setGuardando(true);
    setFallo(null);
    const res = await intentar(accion);
    setGuardando(false);
    if (res?.ok) {
      onOpenChange(false);
      avisarListo(textoListo(res.data), deshacer?.(res.data));
      return;
    }
    const actual = loNuevo<unknown>(res);
    let mensaje: string | null = textoDeFallo(res);
    if (res && actual !== null) {
      const t = traducirChoque ? traducirChoque(actual, res.message, antes) : { vista: actual as ReformersVista, mensaje };
      alChocar(t.vista);
      mensaje = t.mensaje;
    }
    setFijo(null);
    const delCampo = res?.field === 'label';
    setFallo(mensaje ? { mensaje, campo: delCampo } : null);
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

/**
 * Los botones de cada hoja. `form`: el principal envía ese formulario en vez de llamar a `onGuardar`. Mientras guarda solo
 * queda «Guardando…» (vuelta 2 de «Sacar de uso», estado e, y p3-linea.js:152-156; decisión del usuario, 2026-12-11). Sin
 * `dejarlo`, solo el principal: la hoja lleva la ✕ (D-69; crítica 1, 2026-12-15).
 */
function Botones({ texto, apagado = false, guardando, form, onGuardar, dejarlo, onDejarlo }: { texto: string; apagado?: boolean; guardando: boolean; form?: string; onGuardar?: () => void; dejarlo?: string; onDejarlo?: () => void }) {
  return (
    <BotonesHoja
      principal={
        <Button type={form ? 'submit' : 'button'} form={form} onClick={onGuardar} disabled={apagado} loading={guardando}>
          {guardando ? 'Guardando…' : texto}
        </Button>
      }
      secundario={
        guardando || !dejarlo ? undefined : (
          <Button variant="secondary" onClick={onDejarlo}>
            {dejarlo}
          </Button>
        )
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
      // Con ✕ y sin «No, dejarlo así»: la hoja solo sale, no se pierde nada guardado (D-69; crítica 1, 2026-12-15). Mientras
      // guarda, sin ✕.
      sinSalida={!guardando}
      icono={<Pencil />}
      titulo={`¿Dónde está el reformer ${r.number}?`}
      error={fallo?.mensaje ?? null}
      idError={idError}
      initialFocus={campo}
      botones={<Botones form={form} texto={boton.texto} apagado={boton.apagado} guardando={guardando} />}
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

const ICONO_NUMERO: Record<IconoNumero, ReactNode> = { boleto: <Ticket />, users: <Users />, pasa: <ArrowRight />, cancela: <CircleX /> };
const ICONO_APOYO: Record<IconoApoyo, ReactNode> = { chat: <MessageSquare />, ren: <RefreshCw /> };

/**
 * «¿Sacar de uso el reformer 4?» (vuelta 2 de «Sacar de uso», estados a a h2; grupo F del bloque 10): se abre ya con la
 * vista previa (la pidió el interruptor) y confirma con su `visto`. Si algo cambió mientras, el servidor responde con la
 * lista y la vista previa de ahora: la hoja pasa a los números, la lista y el botón nuevos, con qué cambió en el lugar del
 * renglón de apoyo. Si ya no hay nada que sacar (ya lo sacaron o es el único), solo queda «Entendido».
 */
export function HojaSacar({
  reformer,
  previa: deLaVista,
  open,
  onOpenChange,
  alChocar,
  sacar = sacarDeUsoAction,
}: Comun & {
  reformer: ReformerVista;
  previa: PreviaSacar;
  /** La acción de confirmar; el muestrario pone una de prueba (choques, guardando y error). */
  sacar?: typeof sacarDeUsoAction;
}) {
  const [previa, setPrevia] = useState(deLaVista);
  const traducirChoque: TraducirChoque<{ r: ReformerVista; previa: PreviaSacar }> = (actual, mensaje, antes) => {
    const c = actual as ChoqueSacar;
    setPrevia(c.previa);
    return { vista: c.vista, mensaje: antes.previa.estado === 'lista' ? textoDelCambio(antes.previa, c.previa, mensaje) : null };
  };
  const { visto, guardando, fallo, guardar, alCerrar } = useGuardar({ r: reformer, previa }, { onOpenChange, alChocar, traducirChoque });
  const { r } = visto;
  const hoja = estadoHojaSacar(r.number, visto.previa);
  // En computadora, dónde está; en celular sale (vuelta 2). El único en uso lleva el suyo también en celular (d).
  const donde = `${conMayuscula(r.label)}.`;

  if (hoja.tipo === 'aviso') {
    return (
      <HojaD33
        open={open}
        onOpenChange={alCerrar}
        icono={<TriangleAlert />}
        titulo={hoja.titulo}
        bajoTitulo={hoja.bajoTitulo ?? donde}
        bajoTituloSoloPc={!hoja.bajoTitulo}
        error={hoja.error}
        botones={
          <BotonesHoja
            principal={
              <Button variant="secondary" onClick={() => onOpenChange(false)}>
                Entendido
              </Button>
            }
          />
        }
      />
    );
  }

  const lista = visto.previa.estado === 'lista' ? visto.previa : null;
  return (
    <HojaD33
      open={open}
      onOpenChange={alCerrar}
      icono={<TriangleAlert />}
      titulo={hoja.titulo}
      bajoTitulo={donde}
      bajoTituloSoloPc
      apoyo={[
        <Pie key="apoyo" icono={ICONO_APOYO[hoja.apoyo.icono]}>
          {hoja.apoyo.texto}
        </Pie>,
      ]}
      error={fallo?.mensaje ?? null}
      botones={
        <Botones
          texto={hoja.boton}
          guardando={guardando}
          onGuardar={() =>
            lista &&
            guardar(
              () => sacar({ reformerId: r.id, visto: lista.visto }),
              (f) => textoListoFuera(r.number, f),
              (f) => (sePuedeDeshacer(f) ? () => volverAUsarAction({ reformerId: r.id, marca: f.marca }) : undefined),
            )
          }
          dejarlo="No, dejarlo en uso"
          onDejarlo={() => onOpenChange(false)}
        />
      }
    >
      <NumerosGrandes>
        {hoja.numeros.map((n) => (
          <NumeroGrande key={n.icono} valor={n.valor} etiqueta={n.etiqueta} icono={ICONO_NUMERO[n.icono]} />
        ))}
      </NumerosGrandes>
      {(hoja.filas.length > 0 || hoja.apartados.length > 0) && <ListaNoCabe filas={hoja.filas} apartados={hoja.apartados} />}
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
      // Con ✕ y sin «No, dejarlo así» (D-69; crítica 1, 2026-12-15). Mientras guarda, sin ✕.
      sinSalida={!guardando}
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
      botones={<Botones form={form} texto={`Agregar el reformer ${n}`} guardando={guardando} />}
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
