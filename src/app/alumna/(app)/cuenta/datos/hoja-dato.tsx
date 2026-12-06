'use client';

import { ArrowLeft } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { updateProfileAction } from '@/app/alumna/_acciones/perfil';
import { AButton } from '@/components/alumna/button';
import { ASinInternet } from '@/components/alumna/button-error';
import { CountryList } from '@/components/alumna/country-list';
import { ET } from '@/components/alumna/et';
import { AField, AFieldError, AInput, A_SELECT } from '@/components/alumna/field';
import { ANotice } from '@/components/alumna/notice';
import { APhoneField } from '@/components/alumna/phone-field';
import { ASheet, ASheetFooter, ASheetHeader } from '@/components/alumna/sheet';
import { ALUMNA_NETWORK_ERROR } from '@/lib/alumna/auth-messages';
import { MESES } from '@/lib/alumna/fechas';
import { DATOS, fechaDePartes, partesDeFecha, type DatoId, type MisDatos } from '@/lib/alumna/mis-datos';
import { countryOptions, joinPhone, splitPhone, type CountryCode } from '@/lib/phone';
import { cn } from '@/lib/utils';

const digits = (v: string) => v.replace(/\D/g, '');

/**
 * «Cancelar» (`.btn.quieto` del dibujo): un botón sin fondo ni línea, 14 px y 500, 13 × 16 de relleno con su borde
 * transparente (49 de alto, como «Guardar»). No cambia al pasar el cursor.
 */
const QUIETO =
  'inline-flex min-h-11 items-center justify-center rounded-full border border-transparent px-4 py-[13px] text-sm leading-[21px] font-medium text-ink outline-none focus-visible:ring-2 focus-visible:ring-ink focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:cursor-not-allowed disabled:opacity-50';

type Props = {
  /** El dato que se está cambiando; null con la hoja cerrada. */
  dato: DatoId | null;
  datos: MisDatos;
  onClose: () => void;
  /** Guardó: la página cierra la hoja, se vuelve a leer y enseña el aviso. */
  onListo: (dato: DatoId) => void;
};

/** Mis datos › «Cambiar» (pantalla A, `.hoja.f2-ed`): un solo campo, «Guardar» y «Cancelar». 440 px en computadora. */
export function HojaDato({ dato, datos, onClose, onListo }: Props) {
  // El último dato abierto se queda puesto mientras la hoja se va (Base UI la deja 500 ms): así no se vacía al bajar.
  // `n` sube cada vez que se abre, para que el formulario empiece limpio (sin el error ni lo escrito antes).
  const [previo, setPrevio] = useState(dato);
  const [abierto, setAbierto] = useState<{ dato: DatoId; n: number } | null>(dato ? { dato, n: 0 } : null);
  if (dato !== previo) {
    setPrevio(dato);
    if (dato) setAbierto({ dato, n: (abierto?.n ?? 0) + 1 });
  }
  return (
    <ASheet open={dato !== null} onClose={onClose} size="cuenta">
      {abierto ? <CuerpoDato key={abierto.n} dato={abierto.dato} datos={datos} onClose={onClose} onListo={onListo} /> : null}
    </ASheet>
  );
}

function CuerpoDato({ dato, datos, onClose, onListo }: Props & { dato: DatoId }) {
  const [name, setName] = useState(datos.name);
  const [lastName, setLastName] = useState(datos.lastName);
  const [phone, setPhone] = useState(datos.phone ?? '');
  const [prefer, setPrefer] = useState<CountryCode>(() => splitPhone(datos.phone ?? '').country);
  const inicio = partesDeFecha(datos.birthDate);
  const [dia, setDia] = useState(inicio.dia);
  const [mes, setMes] = useState(inicio.mes);
  const [anio, setAnio] = useState(inicio.anio);
  const [view, setView] = useState<'dato' | 'paises'>('dato');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ field?: string; message: string; offline?: boolean } | null>(null);
  const options = useMemo(() => (typeof window === 'undefined' ? [] : countryOptions()), []);
  const { country, national } = splitPhone(phone, prefer);
  const errorOf = (field: string) => (error?.field === field ? error.message : undefined);

  // Al regresar de la lista de países, el foco vuelve a la lada (como Tus datos: dos cuadros, por Base UI).
  const seen = useRef(view);
  useEffect(() => {
    const back = seen.current === 'paises' && view === 'dato';
    seen.current = view;
    if (!back) return;
    let second = 0;
    const first = requestAnimationFrame(() => {
      second = requestAnimationFrame(() => document.getElementById('dato-celular-pais')?.focus());
    });
    return () => {
      cancelAnimationFrame(first);
      cancelAnimationFrame(second);
    };
  }, [view]);

  function pickCountry(next: CountryCode) {
    setPrefer(next);
    setPhone(joinPhone(next, national));
    setView('dato');
  }

  function cambios() {
    if (dato === 'nombre') return { name, lastName };
    if (dato === 'cel') return { phone };
    return { birthDate: fechaDePartes(dia, mes, anio) };
  }

  async function guardar(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    const result = await updateProfileAction(cambios()).catch(() => ({ ok: false as const, message: ALUMNA_NETWORK_ERROR, field: undefined, offline: true }));
    setBusy(false);
    if (!result.ok) {
      setError({ field: result.field, message: result.message, offline: 'offline' in result });
      return;
    }
    onListo(dato);
  }

  if (view === 'paises') {
    return (
      <div
        className="flex flex-col gap-4"
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.preventDefault();
            e.stopPropagation();
            setView('dato');
          }
        }}
      >
        <ASheetHeader title="¿De dónde es tu número?" />
        <button
          type="button"
          aria-label="Regresar a tu celular"
          onClick={() => setView('dato')}
          className="grid size-11 shrink-0 place-items-center self-start rounded-full border border-(--a-field) bg-(--a-card) text-ink outline-none transition-colors hover:border-ink focus-visible:ring-2 focus-visible:ring-ink focus-visible:ring-offset-2 focus-visible:ring-offset-background motion-reduce:transition-none"
        >
          <ArrowLeft aria-hidden className="size-[18px]" strokeWidth={1.6} />
        </button>
        <CountryList options={options} selected={country} onPick={pickCountry} variant="hoja" />
      </div>
    );
  }

  const birthError = errorOf('birthDate');
  const general = error && !error.offline && !error.field ? error.message : null;
  return (
    <>
      {/* `.hoja-c`: la etiqueta va con el título (24 px en celular, 28 en computadora) y la ✕ a su altura. */}
      <ASheetHeader compact step={<p className={ET}>Mis datos</p>} title={DATOS[dato].titulo} />
      {/* `.f2-edc`: 14 px entre piezas, 4 arriba y 8 abajo. Las etiquetas del dibujo no llevan ícono. */}
      <form id="dato-form" onSubmit={guardar} noValidate className="flex flex-col gap-3.5 pt-1 pb-2">
        {dato === 'nombre' ? (
          <div className="grid grid-cols-2 gap-3">
            <AField id="dato-nombre" label="Nombre" placeholder="Nombre" autoComplete="given-name" autoCapitalize="words" maxLength={60} value={name} onChange={(e) => setName(e.target.value)} error={errorOf('name')} />
            <AField id="dato-apellido" label="Apellido" placeholder="Apellido" autoComplete="family-name" autoCapitalize="words" maxLength={60} value={lastName} onChange={(e) => setLastName(e.target.value)} error={errorOf('lastName')} />
          </div>
        ) : null}
        {dato === 'cel' ? (
          <APhoneField id="dato-celular" label="Celular" value={phone} onChange={setPhone} country={prefer} onCountryChange={setPrefer} onOpenList={() => setView('paises')} error={errorOf('phone')} />
        ) : null}
        {dato === 'cumple' ? (
          <fieldset className="flex min-w-0 flex-col gap-2">
            <legend className="mb-2 text-sm leading-[21px] font-medium text-ink">Fecha de nacimiento</legend>
            {/* `nacH` con «tres»: 8 px entre los tres, en la proporción de Tus datos. */}
            <div className="grid grid-cols-[minmax(0,90fr)_minmax(0,169fr)_minmax(0,112fr)] gap-2">
              <AInput aria-label="Día" inputMode="numeric" autoComplete="bday-day" placeholder="Día" maxLength={2} value={dia} onChange={(e) => setDia(digits(e.target.value))} aria-invalid={birthError ? true : undefined} aria-describedby={birthError ? 'dato-nacimiento-error' : undefined} className="px-4" />
              <select aria-label="Mes" autoComplete="bday-month" value={mes} onChange={(e) => setMes(e.target.value)} aria-invalid={birthError ? true : undefined} aria-describedby={birthError ? 'dato-nacimiento-error' : undefined} className={cn(A_SELECT, !mes && 'text-ink/50')}>
                <option value="">Mes</option>
                {MESES.map((m, i) => (
                  <option key={m} value={String(i + 1).padStart(2, '0')}>
                    {m[0].toUpperCase() + m.slice(1)}
                  </option>
                ))}
              </select>
              <AInput aria-label="Año" inputMode="numeric" autoComplete="bday-year" placeholder="Año" maxLength={4} value={anio} onChange={(e) => setAnio(digits(e.target.value))} aria-invalid={birthError ? true : undefined} aria-describedby={birthError ? 'dato-nacimiento-error' : undefined} className="px-4" />
            </div>
            {birthError ? <AFieldError id="dato-nacimiento-error">{birthError}</AFieldError> : null}
          </fieldset>
        ) : null}
        {general ? <ANotice tone="error">{general}</ANotice> : null}
      </form>
      <ASheetFooter>
        <AButton type="submit" form="dato-form" block loading={busy} failed={error?.offline} aria-describedby={error?.offline ? 'dato-falla' : undefined}>
          {busy ? 'Guardando…' : 'Guardar'}
        </AButton>
        {/* `.e2-err`: a todo el ancho y a la izquierda, aunque el pie de la hoja vaya al centro. */}
        {error?.offline ? <ASinInternet id="dato-falla" className="w-full text-left" /> : null}
        <button type="button" onClick={onClose} disabled={busy} className={QUIETO}>
          Cancelar
        </button>
      </ASheetFooter>
    </>
  );
}
