'use client';

import { Cake, ChevronDown } from 'lucide-react';
import { useEffect, useRef, useState, type ChangeEvent, type FocusEvent, type KeyboardEvent } from 'react';
import { AFieldError, A_INPUT } from '@/components/alumna/field';
import { MESES_NOMBRE, avisoDeFecha, mesAlSalir, mesesPosibles, teclearAnio, teclearDia, teclearMes, type Parte, type PartesFecha } from '@/lib/alumna/fecha-nacimiento';
import { REDUCED_MOTION_MQ } from '@/lib/breakpoints';
import { cn } from '@/lib/utils';

/** Lo que marcó el botón (o el servidor): qué partes van en tierra y su texto. Gana al aviso de mientras escribe. */
export type ErroresFecha = { partes: Parte[]; texto: string };

type Props = {
  /** Base de los ids: `<id>-dia`, `<id>-mes`, `<id>-anio`, `<id>-meses`, `<id>-rotulo` y `<id>-error`. */
  id: string;
  value: PartesFecha;
  /**
   * Recibe una función que arma lo nuevo sobre lo último (el `setState` del padre la acepta tal cual): así dos cambios
   * seguidos, antes de pintar, no se pisan.
   */
  onChange: (cambia: (v: PartesFecha) => PartesFecha) => void;
  errores?: ErroresFecha | null;
  /** El pastel junto al rótulo: en Tus datos sí; en Tu cumpleaños no (`fechaL` con `ico: false`). */
  icono?: boolean;
  /** 8 px entre los tres (la hoja de Mis datos) en vez de 10 (Tus datos), como hoy. */
  compacta?: boolean;
  /** "2026-12-15", hoy en Cancún: el año no pasa de aquí. */
  hoy: string;
};

/** La sacudida de lo que no entra (`gl-no`: 0.24 s, −4 y +4 px). Con movimiento reducido, nada. */
function sacudir(el: Element | null) {
  if (!(el instanceof HTMLElement) || window.matchMedia(REDUCED_MOTION_MQ).matches) return;
  el.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-4px)', offset: 0.25 }, { transform: 'translateX(4px)', offset: 0.75 }, { transform: 'translateX(0)' }], { duration: 240, easing: 'ease-in-out' });
}

/**
 * ¿Lo escribió ella, tecla por tecla (o con el teclado del celular, que compone)? El autocompletado del navegador, pegar o
 * arrastrar no cuentan: llenan el campo sin mover el foco.
 */
function loEscribe(e: ChangeEvent<HTMLInputElement>): boolean {
  const tipo = (e.nativeEvent as InputEvent).inputType;
  return tipo === 'insertText' || tipo === 'insertCompositionText';
}

/**
 * La fecha de nacimiento (primera crítica de la alumna, PC1; `l-fec` y `l-cum`): día, mes y año. El mes se escribe («9»,
 * «09», «sep», «septiembre») o se escoge de la lista de cuatro columnas, que abre bajo los tres y hace crecer la hoja (nunca
 * queda debajo del botón). Lo que no cabe no entra y el campo se sacude; al completar pasa solo al siguiente; borrar en un
 * campo vacío regresa al anterior. El día que no cabe en el mes y la fecha que todavía no llega se dicen al escribir.
 */
export function CampoFecha({ id, value, onChange, errores, icono = false, compacta = false, hoy }: Props) {
  const dia = useRef<HTMLInputElement>(null);
  const mes = useRef<HTMLInputElement>(null);
  const anio = useRef<HTMLInputElement>(null);
  const cajaMes = useRef<HTMLSpanElement>(null);
  const flecha = useRef<HTMLButtonElement>(null);
  const lista = useRef<HTMLDivElement>(null);
  // Mientras se pasa solo del mes al año tras escoger: el mes que se deja ya está escogido, aunque `value` aún no lo traiga.
  const pasando = useRef(false);
  // Los meses que se enseñan; null: cerrada. Al cerrarse se quedan los últimos, para que la lista se vaya con ellos.
  const [meses, setMeses] = useState<number[] | null>(null);
  const [ultimos, setUltimos] = useState<number[]>([]);
  // La opción activa de la lista (combobox): la mueven las flechas, Home y End; Enter la escoge. Su contorno, el de la lista
  // de países (`country-list.tsx`), sale solo cuando se mueve con el teclado; al escribir vuelve a la primera y sin contorno.
  const [activa, setActiva] = useState(0);
  const [teclado, setTeclado] = useState(false);
  const hasta = Number(hoy.slice(0, 4));
  const vistos = meses ?? ultimos;
  const actual = Math.min(activa, Math.max(vistos.length - 1, 0));
  const opcionId = (n: number) => `${id}-mes-${n}`;

  function abrir(ns: number[] | null, enLa = 0, conTeclado = false) {
    setMeses(ns);
    if (!ns) return;
    setUltimos(ns);
    setActiva(enLa);
    setTeclado(conTeclado);
  }

  /** Mover la activa con el teclado; con la lista cerrada, la abre en el mes escogido (o en la primera, o la última hacia arriba). */
  function mueve(a: (actual: number, ultimo: number) => number, alAbrir: 'primera' | 'ultima') {
    if (!meses) {
      const ns = mesesPosibles(value.mes ? '' : value.mesTexto);
      const escogido = ns.indexOf(value.mes);
      return abrir(ns, escogido >= 0 ? escogido : alAbrir === 'primera' ? 0 : ns.length - 1, true);
    }
    setActiva(a(actual, meses.length - 1));
    setTeclado(true);
  }

  // Tocar fuera la cierra, como la lista de países: con el clic ya hecho. La flecha, el campo del mes y las opciones no
  // cuentan como fuera.
  useEffect(() => {
    if (!meses) return;
    const fuera = (e: MouseEvent) => {
      const t = e.target as Node;
      if (!cajaMes.current?.contains(t) && !lista.current?.contains(t)) setMeses(null);
    };
    document.addEventListener('click', fuera);
    return () => document.removeEventListener('click', fuera);
  }, [meses]);

  // Al abrir, la lista queda a la vista dentro de lo que rueda (`ensena()`), otra vez al terminar de crecer.
  useEffect(() => {
    if (!meses) return;
    const ve = () => lista.current?.scrollIntoView({ block: 'nearest' });
    ve();
    const t = window.setTimeout(ve, 240);
    return () => window.clearTimeout(t);
  }, [meses]);

  const pon = (parte: Partial<PartesFecha>) => onChange((v) => ({ ...v, ...parte }));

  function ponMes(n: number, sigue: boolean) {
    pon({ mes: n, mesTexto: MESES_NOMBRE[n - 1] });
    abrir(null);
    if (!sigue) return;
    // `focus()` deja el mes en ese momento: sin esto, `salirDelMes` vería lo escrito antes (p. ej. «1») y escogería otro.
    pasando.current = true;
    anio.current?.focus();
    pasando.current = false;
  }

  // Al completar cada campo se pasa solo al siguiente, pero solo si ella lo escribió (`loEscribe`).
  function cambiaDia(e: ChangeEvent<HTMLInputElement>) {
    const r = teclearDia(e.target.value, value.mes, value.anio);
    if (!r.acepta) sacudir(dia.current);
    pon({ dia: r.valor });
    if (r.pasa && loEscribe(e)) mes.current?.focus();
  }

  function cambiaMes(e: ChangeEvent<HTMLInputElement>) {
    const r = teclearMes(e.target.value);
    if (!r.acepta) return sacudir(cajaMes.current);
    if (r.mes) return ponMes(r.mes, loEscribe(e));
    // Lo que llenó el navegador («1») se escoge de una vez, como al salir del campo; sin lista ni foco.
    const n = loEscribe(e) ? null : mesAlSalir(r.texto);
    if (n) return ponMes(n, false);
    pon({ mes: 0, mesTexto: r.texto });
    abrir(r.lista);
  }

  function cambiaAnio(e: ChangeEvent<HTMLInputElement>) {
    const r = teclearAnio(e.target.value, hasta);
    if (!r.acepta) sacudir(anio.current);
    pon({ anio: r.valor });
    if (r.completo && loEscribe(e)) anio.current?.blur();
  }

  function teclaMes(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Backspace' && !e.currentTarget.value) {
      e.preventDefault();
      dia.current?.focus();
    } else if (e.key === 'Backspace' && value.mes) {
      // El mes escogido se borra completo.
      e.preventDefault();
      pon({ mes: 0, mesTexto: '' });
    } else if (e.key === 'Enter' && meses?.length) {
      e.preventDefault();
      ponMes(meses[actual], true);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      mueve((i, u) => Math.min(i + 1, u), 'primera');
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      mueve((i) => Math.max(i - 1, 0), 'ultima');
    } else if ((e.key === 'Home' || e.key === 'End') && meses?.length) {
      // Con la lista abierta van a la primera y a la última; cerrada, mueven el cursor como siempre.
      e.preventDefault();
      setActiva(e.key === 'Home' ? 0 : meses.length - 1);
      setTeclado(true);
    }
  }

  // Esc con la lista abierta, esté el foco en el mes, en la flecha o en otro de los tres, cierra solo la lista: lo marca como
  // usado y la hoja no se cierra (`ASheet` respeta el Esc ya usado, como `escCierraLaLista` de la lista de países).
  function escCierraLaLista(e: KeyboardEvent<HTMLDivElement>) {
    if (e.key !== 'Escape' || !meses) return;
    e.preventDefault();
    e.stopPropagation();
    abrir(null);
  }

  function teclaAnio(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Backspace' && !e.currentTarget.value) {
      e.preventDefault();
      mes.current?.focus();
    }
  }

  function salirDelMes(e: FocusEvent<HTMLInputElement>) {
    if (pasando.current) return;
    const a = e.relatedTarget;
    if (a instanceof Node && (lista.current?.contains(a) || flecha.current?.contains(a))) return;
    if (value.mes) return;
    const n = mesAlSalir(value.mesTexto);
    if (n) ponMes(n, false);
  }

  const aviso = errores ? null : avisoDeFecha(value, hoy);
  const marcadas: Parte[] = errores ? errores.partes : aviso ? [aviso.campo] : [];
  const texto = errores?.texto ?? aviso?.texto ?? null;
  const errorId = texto ? `${id}-error` : undefined;
  const marca = (p: Parte) => (marcadas.includes(p) ? true : undefined);

  return (
    // `data-campo`: Tus datos le cambia el aire entre rótulo, campo y aviso cuando hay avisos (`.gl-err .campo`).
    <div role="group" data-campo="" aria-labelledby={`${id}-rotulo`} onKeyDown={escCierraLaLista} className="flex min-w-0 flex-col gap-2">
      <span id={`${id}-rotulo`} className="flex items-center gap-1.5 text-sm leading-[21px] font-medium text-ink">
        {icono ? <Cake aria-hidden className="size-[15px] shrink-0" strokeWidth={1.6} /> : null}
        Fecha de nacimiento
      </span>
      {/* Los tres y su lista van juntos: la lista cerrada no deja aire, sea cual sea el del grupo (8, o 6 y 4 con avisos en Tus datos). */}
      <div className="flex min-w-0 flex-col">
        {/* `.gl-tres`: día, mes y año en `.8fr 1.6fr 1fr`. */}
        <div className={cn('grid grid-cols-[minmax(0,.8fr)_minmax(0,1.6fr)_minmax(0,1fr)]', compacta ? 'gap-2' : 'gap-2.5')}>
          <input
            ref={dia}
            id={`${id}-dia`}
            aria-label="Día"
            inputMode="numeric"
            autoComplete="bday-day"
            placeholder="Día"
            maxLength={2}
            value={value.dia}
            onChange={cambiaDia}
            aria-invalid={marca('dia')}
            aria-describedby={errorId}
            className={cn(A_INPUT, 'px-4')}
          />
          {/* `.inp.gl-mes`: la pastilla con el campo y la flecha dentro; el aro sale si cualquiera de los dos tiene el foco. */}
          <span
            ref={cajaMes}
            className={cn(
              A_INPUT,
              'flex items-center gap-0 pr-1 pl-4 focus-within:border-ink focus-within:shadow-[0_0_0_2px_var(--ink)]',
              marca('mes') && 'border-em shadow-[0_0_0_1px_var(--em)]',
            )}
          >
            <input
              ref={mes}
              id={`${id}-mes`}
              role="combobox"
              aria-label="Mes"
              aria-expanded={!!meses}
              aria-controls={`${id}-meses`}
              aria-autocomplete="list"
              aria-activedescendant={meses?.length ? opcionId(meses[actual]) : undefined}
              autoComplete="bday-month"
              autoCapitalize="off"
              spellCheck={false}
              placeholder="Mes"
              value={value.mesTexto}
              onChange={cambiaMes}
              onKeyDown={teclaMes}
              onBlur={salirDelMes}
              aria-invalid={marca('mes')}
              aria-describedby={errorId}
              className="h-full w-full min-w-0 flex-1 bg-transparent py-3.5 outline-none placeholder:text-ink/60"
            />
            {/* `.gl-fl`: 40 × 44, redonda, 8 px sobre el campo; flecha de 16 con trazo 1.8. */}
            <button
              ref={flecha}
              type="button"
              aria-label="Ver los meses"
              aria-expanded={!!meses}
              aria-controls={`${id}-meses`}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                const ns = mesesPosibles('');
                abrir(meses ? null : ns, Math.max(ns.indexOf(value.mes), 0));
                mes.current?.focus();
              }}
              className="-ml-2 grid h-11 w-10 shrink-0 place-items-center rounded-full text-(--a-txt2)"
            >
              <ChevronDown aria-hidden className="size-4" strokeWidth={1.8} />
            </button>
          </span>
          <input
            ref={anio}
            id={`${id}-anio`}
            aria-label="Año"
            inputMode="numeric"
            autoComplete="bday-year"
            placeholder="Año"
            maxLength={4}
            value={value.anio}
            onChange={cambiaAnio}
            onKeyDown={teclaAnio}
            aria-invalid={marca('anio')}
            aria-describedby={errorId}
            className={cn(A_INPUT, 'px-4')}
          />
        </div>
        {/* `.gl-ms`: crece de 0 a lo suyo y baja a 8 de los tres (cerrada no deja aire); 4 columnas de botones de 44. */}
        <div
          data-abierta={meses ? '' : undefined}
          className="invisible mt-0 grid grid-rows-[0fr] transition-[grid-template-rows,margin-top,visibility] duration-[220ms] ease-[cubic-bezier(.2,.7,.2,1)] motion-reduce:transition-none data-abierta:visible data-abierta:mt-2 data-abierta:grid-rows-[1fr]"
        >
          <div ref={lista} id={`${id}-meses`} role="listbox" aria-label="Meses" className="grid min-h-0 scroll-mb-2 grid-cols-4 gap-x-1 overflow-hidden">
            {vistos.map((n, i) => (
              <button
                key={n}
                id={opcionId(n)}
                type="button"
                role="option"
                aria-selected={n === value.mes}
                tabIndex={-1}
                onMouseDown={(e) => e.preventDefault()}
                // Al tocarla ya no se mueve con el teclado: mientras se encoge, el contorno pasa al mes tocado.
                onClick={() => {
                  setTeclado(false);
                  ponMes(n, true);
                }}
                // El contorno lo lleva un solo mes: mientras se mueve con el teclado, la activa (el escogido lo pierde); si no,
                // el escogido, como el dibujo. Al abrir con las flechas la activa cae en el escogido y se ve igual. Sin mirar
                // `meses`: al cerrarla sin escoger, el contorno no brinca mientras se encoge; `abrir()` pone `teclado` al abrir.
                className={cn(
                  'h-11 rounded-full text-sm font-medium whitespace-nowrap text-ink hover:bg-ink/6',
                  teclado ? i === actual && 'shadow-[inset_0_0_0_1px_var(--ink)]' : 'aria-selected:shadow-[inset_0_0_0_1px_var(--ink)]',
                )}
              >
                {MESES_NOMBRE[n - 1]}
              </button>
            ))}
          </div>
        </div>
      </div>
      {texto ? (
        <AFieldError id={`${id}-error`} className="motion-safe:animate-[a-baja_.22s_ease-out_both]">
          {texto}
        </AFieldError>
      ) : null}
    </div>
  );
}
