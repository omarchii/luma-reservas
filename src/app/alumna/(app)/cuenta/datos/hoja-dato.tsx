'use client';

import { useState, type FormEvent } from 'react';
import { saveEmergencyContactAction, updateProfileAction } from '@/app/alumna/_acciones/perfil';
import { AButton } from '@/components/alumna/button';
import { ASinInternet } from '@/components/alumna/button-error';
import { ET } from '@/components/alumna/et';
import { CampoFecha, type ErroresFecha } from '@/components/alumna/campo-fecha';
import { AField } from '@/components/alumna/field';
import { ANotice } from '@/components/alumna/notice';
import { APhoneField } from '@/components/alumna/phone-field';
import { FIJO_TECLADO, HOJA_TECLADO, RUEDA_TECLADO } from '@/components/alumna/rueda-teclado';
import { ASheet, ASheetFooter, ASheetHeader } from '@/components/alumna/sheet';
import { useCampoALaVista } from '@/components/alumna/use-campo-a-la-vista';
import { ALUMNA_NETWORK_ERROR } from '@/lib/alumna/auth-messages';
import { avisoDeFecha, faltaDeFecha, fechaIso, partesDeIso, type PartesFecha } from '@/lib/alumna/fecha-nacimiento';
import { CONTACTO_CELULAR_CORTO, CONTACTO_FALTA_CELULAR, CONTACTO_FALTA_NOMBRE, DATOS, contactoCelularCorto, faltaAlContacto, type DatoId, type MisDatos } from '@/lib/alumna/mis-datos';
import { studioDate } from '@/lib/booking/time';
import { displayPhone, splitPhone, type CountryCode } from '@/lib/phone';
import { cn } from '@/lib/utils';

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
 * Sube sobre el teclado (`teclado`, primera crítica, C2; `l-tec-cum`, `l-tec-cto`): se va «Mis datos» y lo de en medio rueda;
 * el título, la ✕ y «Guardar» se quedan; 12 px entre piezas (8 a 360).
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
    <ASheet open={dato !== null} onClose={busy ? undefined : onClose} size="dato" teclado className={HOJA_TECLADO}>
      {abierto ? <CuerpoDato key={abierto.n} dato={abierto.dato} datos={datos} busy={busy} setBusy={setBusy} onListo={onListo} /> : null}
    </ASheet>
  );
}

function CuerpoDato({ dato, datos, busy, setBusy, onListo }: Omit<Props, 'onClose'> & { dato: DatoId; busy: boolean; setBusy: (b: boolean) => void }) {
  const [name, setName] = useState(datos.name);
  const [lastName, setLastName] = useState(datos.lastName);
  const [phone, setPhone] = useState(datos.phone ?? '');
  const [prefer, setPrefer] = useState<CountryCode>(() => splitPhone(datos.phone ?? '').country);
  const [fecha, setFecha] = useState<PartesFecha>(() => partesDeIso(datos.birthDate));
  // Hoy en Cancún: el año no pasa de aquí (no se pinta).
  const [hoy] = useState(() => studioDate(new Date()));
  const [fechaError, setFechaError] = useState<ErroresFecha | null>(null);
  const [emergencyName, setEmergencyName] = useState(datos.contacto?.nombre ?? '');
  // El de México sin la lada, como en el renglón; el de otro país, con la suya. Al guardar, el servidor lo escribe completo.
  const [emergencyPhone, setEmergencyPhone] = useState(datos.contacto?.telefono ? displayPhone(datos.contacto.telefono) : '');
  const [error, setError] = useState<{ field?: string; message: string; offline?: boolean } | null>(null);
  const errorOf = (field: string) => (error?.field === field ? error.message : undefined);
  useCampoALaVista();

  function cambios() {
    if (dato === 'nombre') return { name, lastName };
    if (dato === 'cel') return { phone };
    return { birthDate: fechaIso(fecha) };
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
    if (dato === 'cumple') {
      // Lo que falta o no puede ser se dice aquí, junto a la fecha, sin ir al servidor (`l-cum`).
      const falta = faltaDeFecha(fecha);
      if (falta) return setFechaError(falta);
      // El día que no cabe en el mes o la fecha que todavía no llega ya se dicen junto a la fecha: el foco va a ese campo.
      const aviso = avisoDeFecha(fecha, hoy);
      if (aviso) return document.getElementById(`dato-nacimiento-${aviso.campo}`)?.focus();
    }
    setBusy(true);
    setError(null);
    const mandar = dato === 'contacto' ? () => saveEmergencyContactAction({ emergencyName, emergencyPhone }) : () => updateProfileAction(cambios());
    const result = await mandar().catch(() => ({ ok: false as const, message: ALUMNA_NETWORK_ERROR, field: undefined, offline: true }));
    setBusy(false);
    if (!result.ok) {
      // Lo que contestó el servidor de la fecha marca los tres (no dice cuál parte).
      if (result.field === 'birthDate') setFechaError({ partes: ['dia', 'mes', 'anio'], texto: result.message });
      setError({ field: result.field, message: result.message, offline: 'offline' in result });
      return;
    }
    onListo(dato);
  }

  const general = error && !error.offline && !error.field ? error.message : null;
  return (
    <>
      {/* `.hoja-c`: la etiqueta va con el título (24 px en celular, 28 en computadora). Con ✕ y sin «Cancelar»: el formulario
          solo sale (D-69; crítica 1, 2026-12-15); mientras guarda, sin ✕. Sigue bajando al deslizar, con Esc o tocando fuera.
          En la del contacto, mientras guarda, la ✕ se va pero su lugar se queda (`.gl-hueco` de `l-hco`: el título no brinca),
          del alto y ancho de la ✕ (44 en celular, 40 en computadora); las demás, sin hueco (respuesta del usuario al plan). */}
      <ASheetHeader
        compact
        step={<p className={cn(ET, 'in-data-[teclado]:hidden')}>Mis datos</p>}
        title={DATOS[dato].titulo}
        className={dato === 'contacto' && busy ? "after:size-11 after:shrink-0 after:content-[''] lg:after:size-10" : undefined}
      />
      {/* `.f2-edc`: 14 px entre piezas, 4 arriba y 8 abajo. Las etiquetas del dibujo no llevan ícono. Con el teclado, rueda
          (`.gl-rueda`). */}
      <form id="dato-form" onSubmit={guardar} noValidate className={cn('flex flex-col gap-3.5 pt-1 pb-2', RUEDA_TECLADO)}>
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
          <CampoFecha
            id="dato-nacimiento"
            compacta
            hoy={hoy}
            value={fecha}
            onChange={(cambia) => {
              setFecha(cambia);
              setFechaError(null);
            }}
            errores={fechaError}
          />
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
      <ASheetFooter className={cn('in-data-[teclado]:pt-0', FIJO_TECLADO)}>
        <AButton type="submit" form="dato-form" block loading={busy} failed={error?.offline} aria-describedby={error?.offline ? 'dato-falla' : undefined}>
          {busy ? 'Guardando…' : 'Guardar'}
        </AButton>
        {/* `.e2-err`: a todo el ancho y a la izquierda, aunque el pie de la hoja vaya al centro. */}
        {error?.offline ? <ASinInternet id="dato-falla" className="w-full text-left" /> : null}
      </ASheetFooter>
    </>
  );
}
