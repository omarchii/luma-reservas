'use client';

import { useState, type FormEvent } from 'react';
import { saveEmergencyContactAction, updateProfileAction } from '@/app/alumna/_acciones/perfil';
import { AButton } from '@/components/alumna/button';
import { ASinInternet } from '@/components/alumna/button-error';
import { ET } from '@/components/alumna/et';
import { AField, AFieldError, AInput, A_SELECT } from '@/components/alumna/field';
import { ANotice } from '@/components/alumna/notice';
import { APhoneField } from '@/components/alumna/phone-field';
import { ASheet, ASheetFooter, ASheetHeader } from '@/components/alumna/sheet';
import { ALUMNA_NETWORK_ERROR } from '@/lib/alumna/auth-messages';
import { MESES } from '@/lib/alumna/fechas';
import { CONTACTO_CELULAR_CORTO, CONTACTO_FALTA_CELULAR, CONTACTO_FALTA_NOMBRE, DATOS, contactoCelularCorto, faltaAlContacto, fechaDePartes, partesDeFecha, type DatoId, type MisDatos } from '@/lib/alumna/mis-datos';
import { displayPhone, splitPhone, type CountryCode } from '@/lib/phone';
import { cn } from '@/lib/utils';

const digits = (v: string) => v.replace(/\D/g, '');

type Props = {
  /** El dato que se está cambiando; null con la hoja cerrada. */
  dato: DatoId | null;
  datos: MisDatos;
  onClose: () => void;
  /** Guardó: la página cierra la hoja, se vuelve a leer y enseña el aviso. */
  onListo: (dato: DatoId) => void;
};

/**
 * Mis datos › «Cambiar» (pantalla A, `.hoja.f2-ed`): un solo campo, «Guardar» y la ✕ (sin «Cancelar»: D-69; crítica 1,
 * 2026-12-15). 520 px en computadora (4c). El contacto de emergencia (primera crítica, PC5; `l-hco`) usa esta misma hoja:
 * nombre y celular, «Guardar» y la ✕.
 */
export function HojaDato({ dato, datos, onClose, onListo }: Props) {
  // El último dato abierto se queda puesto mientras la hoja se va (Base UI la deja 500 ms): así no se vacía al bajar.
  // `n` sube cada vez que se abre, para que el formulario empiece limpio (sin el error ni lo escrito antes).
  const [previo, setPrevio] = useState(dato);
  const [abierto, setAbierto] = useState<{ dato: DatoId; n: number } | null>(dato ? { dato, n: 0 } : null);
  if (dato !== previo) {
    setPrevio(dato);
    if (dato) setAbierto({ dato, n: (abierto?.n ?? 0) + 1 });
  }
  // Mientras guarda no se cierra (ni con la ✕, Esc, tocando fuera ni arrastrándola): sin `onClose`, la hoja no se deja cerrar.
  const [busy, setBusy] = useState(false);
  return (
    <ASheet open={dato !== null} onClose={busy ? undefined : onClose} size="dato">
      {abierto ? <CuerpoDato key={abierto.n} dato={abierto.dato} datos={datos} busy={busy} setBusy={setBusy} onListo={onListo} /> : null}
    </ASheet>
  );
}

function CuerpoDato({ dato, datos, busy, setBusy, onListo }: Omit<Props, 'onClose'> & { dato: DatoId; busy: boolean; setBusy: (b: boolean) => void }) {
  const [name, setName] = useState(datos.name);
  const [lastName, setLastName] = useState(datos.lastName);
  const [phone, setPhone] = useState(datos.phone ?? '');
  const [prefer, setPrefer] = useState<CountryCode>(() => splitPhone(datos.phone ?? '').country);
  const inicio = partesDeFecha(datos.birthDate);
  const [dia, setDia] = useState(inicio.dia);
  const [mes, setMes] = useState(inicio.mes);
  const [anio, setAnio] = useState(inicio.anio);
  const [emergencyName, setEmergencyName] = useState(datos.contacto?.nombre ?? '');
  // El de México sin la lada, como en el renglón; el de otro país, con la suya. Al guardar, el servidor lo escribe completo.
  const [emergencyPhone, setEmergencyPhone] = useState(datos.contacto?.telefono ? displayPhone(datos.contacto.telefono) : '');
  const [error, setError] = useState<{ field?: string; message: string; offline?: boolean } | null>(null);
  const errorOf = (field: string) => (error?.field === field ? error.message : undefined);

  function cambios() {
    if (dato === 'nombre') return { name, lastName };
    if (dato === 'cel') return { phone };
    return { birthDate: fechaDePartes(dia, mes, anio) };
  }

  async function guardar(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    if (dato === 'contacto') {
      // Nombre y celular van juntos (usuario, 2026-12-16): si solo trae uno, se dice bajo el que falta, sin ir al servidor; los
      // dos vacíos quitan el contacto. El celular a medias, igual (`ctoL`, «corto»).
      const falta = faltaAlContacto(emergencyName, emergencyPhone);
      if (falta) return setError({ field: falta, message: falta === 'emergencyName' ? CONTACTO_FALTA_NOMBRE : CONTACTO_FALTA_CELULAR });
      if (contactoCelularCorto(emergencyPhone)) return setError({ field: 'emergencyPhone', message: CONTACTO_CELULAR_CORTO });
    }
    setBusy(true);
    setError(null);
    const mandar = dato === 'contacto' ? () => saveEmergencyContactAction({ emergencyName, emergencyPhone }) : () => updateProfileAction(cambios());
    const result = await mandar().catch(() => ({ ok: false as const, message: ALUMNA_NETWORK_ERROR, field: undefined, offline: true }));
    setBusy(false);
    if (!result.ok) {
      setError({ field: result.field, message: result.message, offline: 'offline' in result });
      return;
    }
    onListo(dato);
  }

  const birthError = errorOf('birthDate');
  const general = error && !error.offline && !error.field ? error.message : null;
  return (
    <>
      {/* `.hoja-c`: la etiqueta va con el título (24 px en celular, 28 en computadora). Con ✕ y sin «Cancelar»: el formulario
          solo sale (D-69; crítica 1, 2026-12-15); mientras guarda, sin ✕. Sigue bajando al deslizar, con Esc o tocando fuera.
          En la del contacto, mientras guarda, la ✕ se va pero su lugar se queda (`.gl-hueco` de `l-hco`: el título no brinca),
          del alto y ancho de la ✕ (44 en celular, 40 en computadora); las demás, sin hueco (respuesta del usuario al plan). */}
      <ASheetHeader
        compact
        step={<p className={ET}>Mis datos</p>}
        title={DATOS[dato].titulo}
        className={dato === 'contacto' && busy ? "after:size-11 after:shrink-0 after:content-[''] lg:after:size-10" : undefined}
      />
      {/* `.f2-edc`: 14 px entre piezas, 4 arriba y 8 abajo. Las etiquetas del dibujo no llevan ícono. */}
      <form id="dato-form" onSubmit={guardar} noValidate className="flex flex-col gap-3.5 pt-1 pb-2">
        {dato === 'nombre' ? (
          <div className="grid grid-cols-2 gap-3">
            <AField id="dato-nombre" label="Nombre" placeholder="Nombre" autoComplete="given-name" autoCapitalize="words" maxLength={60} value={name} onChange={(e) => setName(e.target.value)} error={errorOf('name')} />
            <AField id="dato-apellido" label="Apellido" placeholder="Apellido" autoComplete="family-name" autoCapitalize="words" maxLength={60} value={lastName} onChange={(e) => setLastName(e.target.value)} error={errorOf('lastName')} />
          </div>
        ) : null}
        {dato === 'cel' ? (
          <APhoneField id="dato-celular" label="Celular" value={phone} onChange={setPhone} country={prefer} onCountryChange={setPrefer} error={errorOf('phone')} enLugarEnCelular />
        ) : null}
        {dato === 'cumple' ? (
          <fieldset className="flex min-w-0 flex-col gap-2">
            <legend className="mb-2 text-sm leading-[21px] font-medium text-ink">Fecha de nacimiento</legend>
            {/* `nacH` con «tres»: 8 px entre los tres, en la proporción de Tus datos. La flecha del mes, de 14 como la del «+52»
                (`h-mes-*` de la 4c; la de siempre es de 20). */}
            <div className="grid grid-cols-[minmax(0,90fr)_minmax(0,169fr)_minmax(0,112fr)] gap-2">
              <AInput aria-label="Día" inputMode="numeric" autoComplete="bday-day" placeholder="Día" maxLength={2} value={dia} onChange={(e) => setDia(digits(e.target.value))} aria-invalid={birthError ? true : undefined} aria-describedby={birthError ? 'dato-nacimiento-error' : undefined} className="px-4" />
              <select aria-label="Mes" autoComplete="bday-month" value={mes} onChange={(e) => setMes(e.target.value)} aria-invalid={birthError ? true : undefined} aria-describedby={birthError ? 'dato-nacimiento-error' : undefined} className={cn(A_SELECT, 'bg-size-[14px]!', !mes && 'text-ink/50')}>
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
        {dato === 'contacto' ? (
          // `ctoL` de `mas-3e-l.js`: uno por renglón, para que el nombre quepa completo; 14 px entre los dos (`.gl-edc`).
          <>
            <AField
              id="dato-contacto"
              label="Su nombre"
              placeholder="Nombre"
              autoComplete="off"
              maxLength={80}
              readOnly={busy}
              value={emergencyName}
              onChange={(e) => {
                setEmergencyName(e.target.value);
                if (error?.field === 'emergencyName') setError(null);
              }}
              error={errorOf('emergencyName')}
            />
            <AField
              id="dato-contacto-celular"
              label="Su celular"
              placeholder="998 000 0000"
              type="tel"
              inputMode="tel"
              autoComplete="off"
              maxLength={40}
              readOnly={busy}
              value={emergencyPhone}
              onChange={(e) => {
                setEmergencyPhone(e.target.value);
                if (error?.field === 'emergencyPhone') setError(null);
              }}
              error={errorOf('emergencyPhone')}
            />
          </>
        ) : null}
        {general ? <ANotice tone="error">{general}</ANotice> : null}
      </form>
      <ASheetFooter>
        <AButton type="submit" form="dato-form" block loading={busy} failed={error?.offline} aria-describedby={error?.offline ? 'dato-falla' : undefined}>
          {busy ? 'Guardando…' : 'Guardar'}
        </AButton>
        {/* `.e2-err`: a todo el ancho y a la izquierda, aunque el pie de la hoja vaya al centro. */}
        {error?.offline ? <ASinInternet id="dato-falla" className="w-full text-left" /> : null}
      </ASheetFooter>
    </>
  );
}
