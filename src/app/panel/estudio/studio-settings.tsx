'use client';

import { CalendarX, Clock, ExternalLink, House, Lock, Mail, MapPin, MessageCircle, Navigation, Pencil, Phone } from 'lucide-react';
import { Fragment, useRef, useState } from 'react';
import { ConflictNotice } from '@/components/conflict-notice';
import { ConLado } from '@/components/kit/con-lado';
import { Entra } from '@/components/kit/entra';
import { BotonGuardar, PreguntaAlSalir } from '@/components/kit/guardar';
import { Notice } from '@/components/kit/notice';
import { PageHead } from '@/components/kit/page-head';
import { Sheet } from '@/components/kit/sheet';
import { LimitedField, isFormOverLimit } from '@/components/limited-field';
import { PhoneField } from '@/components/phone-field';
import { UnpublishedNote } from '@/components/publish/unpublished-note';
import { useListoPublicar } from '@/components/publish/use-listo-publicar';
import { TextField } from '@/components/text-field';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Switch } from '@/components/ui/switch';
import { IconoInstagram, WebPie, type WebPieField } from '@/components/web-preview/footer';
import { TEXT_LIMITS } from '@/lib/content/limits';
import { digitsOf } from '@/lib/phone';
import type { SettingKey } from '@/lib/settings/schemas';
import { datosDe, type IconoDato, type TarjetaId } from './estudio-vista';
import { HoursEditor } from './hours-card';
import { guardarConTeclas } from './teclas-hoja';
import { fieldId, useStudioForm, type Initial } from './use-studio-form';

/** Las tarjetas, en el orden del dibujo (ES5, p5-linea.js:94-98), con los grupos de ajustes de cada una. «Enlace para reservar» no va: el dato se queda hasta la 3g. */
const TARJETAS = [
  { id: 'contacto', titulo: 'Contacto', keys: ['contacto'], icono: Phone },
  { id: 'direccion', titulo: 'Dirección', keys: ['direccion'], icono: MapPin },
  { id: 'horario', titulo: 'Horario de atención', keys: ['horario'], icono: Clock },
  { id: 'redes', titulo: 'Redes', keys: ['redes'], icono: IconoInstagram },
] as const satisfies readonly { id: TarjetaId; titulo: string; keys: readonly SettingKey[]; icono: unknown }[];
type Tarjeta = (typeof TARJETAS)[number];

const ICONOS: Record<IconoDato, React.ComponentType<{ className?: string }>> = {
  telefono: Phone,
  whatsapp: MessageCircle,
  correo: Mail,
  calle: MapPin,
  ciudad: House,
  mapa: Navigation,
  horario: Clock,
  cerrado: CalendarX,
  instagram: IconoInstagram,
};

/** La tarjeta del dibujo (`d-tj b3-tj`, p3-linea.css:41-42): 8 20 en celular, 10 24 en computadora; sin el relleno propio de `Card`. */
const TARJETA = 'gap-0 px-5 py-2 lg:px-6 lg:py-2.5';

export function StudioSettings({ initial, canEdit }: { initial: Initial; canEdit: boolean }) {
  const f = useStudioForm(initial, canEdit);
  const listo = useListoPublicar();
  const formRef = useRef<HTMLFormElement>(null);
  const horarioRef = useRef<HTMLButtonElement>(null);
  // La hoja de la última tarjeta que se abrió: se queda pintada mientras la hoja baja al cerrarse.
  const [hoja, setHoja] = useState<Tarjeta | null>(null);
  const [abierta, setAbierta] = useState(false);
  const v = f.values;

  function abrir(t: Tarjeta) {
    setSplitNumbers(false);
    setHoja(t);
    setAbierta(true);
  }
  function cerrar() {
    // Mientras guarda no se cierra: lo que vuelve del servidor se pondría encima de lo ya regresado.
    if (f.saving) return;
    if (hoja) f.revert(hoja.keys);
    setAbierta(false);
  }
  async function guardar(force = false) {
    // Pasado de su límite: el envío normal lo detiene LimitedField (aviso y foco en el campo).
    if (isFormOverLimit(formRef.current)) return formRef.current!.requestSubmit();
    if (await f.save(force)) {
      setAbierta(false);
      listo('Listo.');
      return;
    }
    // El foco va al primer campo que hay que corregir (tras pintar, para
    // que ya traiga `aria-invalid`). Con choque no hay campo marcado y `ConflictNotice` se enfoca solo; no se lee
    // `f.conflict` aquí, que después del `await` sería el valor de antes. (No `enfocarElError` de la 4.8: sin campo
    // marcado iría al botón y le quitaría el foco a `ConflictNotice`.)
    requestAnimationFrame(() => formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
  }

  const field = (key: SettingKey, name: string) => {
    const id = fieldId(key, name);
    return { id, readOnly: !canEdit, busy: f.saving, error: f.errors[id], onBlur: () => f.blur(key, name) };
  };
  // «WhatsApp es el mismo número»: mientras esté prendido, el WhatsApp sigue al teléfono. Al apagarlo se queda el que había, para cambiarlo.
  const [splitNumbers, setSplitNumbers] = useState(false);
  const sameNumber = !splitNumbers && digitsOf(v.contacto.telefono) === v.contacto.whatsapp;
  function toggleSameNumber(on: boolean) {
    setSplitNumbers(!on);
    if (on) f.set('contacto', { ...v.contacto, whatsapp: digitsOf(v.contacto.telefono) }, 'whatsapp');
  }

  const cambiar = (t: Tarjeta) =>
    t.id === 'horario' ? (
      <HoursEditor rows={v.horario.renglones} canEdit={canEdit} saving={f.saving} save={f.saveHours} load={f.loadHours} trigger={horarioRef}>
        {(abrirHorario) => <CambiarBoton ref={horarioRef} titulo={t.titulo} onClick={abrirHorario} />}
      </HoursEditor>
    ) : (
      canEdit && <CambiarBoton titulo={t.titulo} onClick={() => abrir(t)} />
    );

  return (
    <>
      <ConLado
        ladoLabel="Vista previa"
        enAngosto="no"
        lado={
          <>
            {/* La cabecera de la vista previa (b5h-pvh, p5-linea.css:303-304). */}
            <div className="flex items-center justify-between gap-3">
              <p className="text-xs leading-normal font-semibold tracking-[.2em] text-muted-ink uppercase">Así se ve en tu página</p>
              <small className="text-[0.8125rem] text-muted-ink">Vista previa</small>
            </div>
            {/* El marco del navegador (b5h-nav, p5-linea.css:308-311): radio 20, tarjeta blanca; la barra 12 16, letra 13, línea fina abajo, puntos de 7. */}
            <div className="overflow-hidden rounded-[1.25rem] bg-surface shadow-card">
              <div aria-hidden className="flex items-center gap-1.5 border-b border-line px-4 py-3 text-[0.8125rem] text-muted-ink">
                <i className="size-[7px] rounded-full bg-(--line-2) opacity-40" />
                <i className="size-[7px] rounded-full bg-(--line-2) opacity-40" />
                <i className="size-[7px] rounded-full bg-(--line-2) opacity-40" />
                <span className="ml-2 inline-flex items-center gap-1.5">
                  <Lock className="size-3.5" />
                  lumapilates.mx
                </span>
              </div>
              <WebPie contacto={v.contacto} horario={v.horario} instagram={v.redes.instagram} changed={f.flash.changed as WebPieField[]} flashKey={f.flash.key} />
            </div>
            <p className="flex items-center gap-2 text-[0.875rem] text-muted-ink">
              <MapPin aria-hidden className="size-4 shrink-0 text-em" />
              El teléfono y la dirección salen en tu página de Contacto.
            </p>
          </>
        }
      >
        <PageHead eyebrow="Ajustes" eyebrowPhoneOnly title="Estudio" />
        {/* La nota de lo que espera a Gerencia va en su tarjeta blanca, como el dibujo (`d-tj b3-tj`, p3-linea.css:41-42: 8 20,
            10 24 en computadora); sin nota, la tarjeta no se pinta. */}
        <Card className={`${TARJETA} empty:hidden`}>
          <UnpublishedNote canEdit={canEdit} area="estudio" />
        </Card>
        {TARJETAS.map((t, i) => {
          const datos = datosDe(t.id, v);
          return (
            <Entra key={t.id} i={i}>
              {/* `Card` es un div: sin `role` el `aria-labelledby` no le da nombre (axe lo marca) y la prueba no la encuentra como región; igual que gallery-editor.tsx. */}
              <Card role="region" aria-labelledby={`${t.id}-title`} className={TARJETA}>
                {/* Cabeza de la tarjeta (b5-th, p5-linea.css:47): 44 de alto, sin relleno. */}
                <div className="flex min-h-11 items-center justify-between gap-3">
                  <h2 id={`${t.id}-title`} tabIndex={-1} className="min-w-0 font-sans text-xs leading-normal font-semibold tracking-[.2em] text-muted-ink uppercase outline-none">
                    {t.titulo}
                  </h2>
                  {cambiar(t)}
                </div>
                {datos.map((d, j) => (
                  <DatoFila key={`${d.etiqueta}-${j}`} {...d} />
                ))}
                {t.id === 'horario' && datos.length === 0 && <p className="py-3 text-muted-ink">Todavía no hay horario.</p>}
              </Card>
            </Entra>
          );
        })}
      </ConLado>

      <Sheet
        open={abierta}
        onOpenChange={(o) => !o && cerrar()}
        title={hoja?.titulo ?? ''}
        icon={hoja ? <hoja.icono className="size-6" /> : null}
        // 600 en computadora (b3-ph, p3-linea.css:185); en tableta (600 a 1023) la misma ventana, que la Sheet no deja pasar de
        // 560 (D-66). Con ✕ y sin «No, dejarlo así»: la hoja solo sale, no se pierde nada guardado (D-69; crítica 1,
        // 2026-12-15). Mientras guarda no hay ✕ (no se cierra: ver `cerrar`).
        className="ventana:w-[min(37.5rem,calc(100vw-2.5rem))]"
        sinSalida={!f.saving}
        footer={
          // Los botones de la hoja del dibujo (d-seg-b, libre-d.css:610-614): en celular uno sobre otro, al centro, de 230
          // por lo menos, Guardar arriba; desde 600 (ventana) en renglón, al centro, Guardar a la derecha, 12 entre ellos.
          // Los botones están fuera del <form>: Ctrl S con el foco en ellos también guarda.
          <div
            className="flex w-full flex-col items-center gap-2.5 ventana:flex-row-reverse ventana:justify-center ventana:gap-3"
            onKeyDown={(e) => formRef.current && guardarConTeclas(e.nativeEvent, formRef.current)}
          >
            {/* La pieza de la 4.8 (duda 6): apagado con «Cambia algo primero» mientras la hoja no cambie nada; sin «Descartar».
                Al cerrar una hoja (✕, Esc, tocando afuera o bajándola) sus grupos vuelven a lo guardado (`revert`), así que
                `f.dirty` es lo de la hoja abierta. */}
            <BotonGuardar cambios={f.dirty} guardando={f.saving} form="estudio-hoja" className="[&>button]:min-w-[14.375rem] ventana:[&>button]:min-w-0" />
          </div>
        }
      >
        {/* Los campos de la hoja (b3-fo y b3-ph, p3-linea.css:174,180-181): 10 entre uno y otro, 16 en la ventana (desde 600). */}
        <form
          id="estudio-hoja"
          ref={formRef}
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            void guardar();
          }}
          // Ctrl S con la hoja abierta (PreguntaAlSalir no guarda con un diálogo abierto): las reglas de su botón.
          onKeyDown={(e) => guardarConTeclas(e.nativeEvent, e.currentTarget)}
          className="flex flex-col gap-2.5 ventana:gap-4"
        >
          {hoja?.id === 'contacto' && (
            <>
              <PhoneField
                {...field('contacto', 'telefono')}
                label="Teléfono"
                value={v.contacto.telefono}
                onChange={(t) => f.set('contacto', { ...v.contacto, telefono: t, ...(sameNumber && { whatsapp: digitsOf(t) }) }, 'telefono')}
              />
              <label className="flex min-h-11 cursor-pointer items-center justify-between gap-3">
                WhatsApp es el mismo número
                <Switch checked={sameNumber} onCheckedChange={toggleSameNumber} />
              </label>
              {!sameNumber && (
                <PhoneField {...field('contacto', 'whatsapp')} label="WhatsApp" value={v.contacto.whatsapp} onChange={(t) => f.set('contacto', { ...v.contacto, whatsapp: digitsOf(t) }, 'whatsapp')} />
              )}
              <TextField {...field('contacto', 'correo')} label="Correo" type="email" inputMode="email" value={v.contacto.correo} onChange={(t) => f.set('contacto', { ...v.contacto, correo: t }, 'correo')} />
            </>
          )}
          {hoja?.id === 'direccion' && (
            <>
              <LimitedField
                {...field('direccion', 'direccion')}
                label="Calle y local"
                multiline
                max={TEXT_LIMITS.address}
                value={v.direccion.direccion}
                onChange={(t) => f.set('direccion', { ...v.direccion, direccion: t }, 'direccion')}
              />
              <div className="grid grid-cols-2 gap-2.5">
                <TextField
                  {...field('direccion', 'cp')}
                  label="Código postal"
                  inputMode="numeric"
                  value={v.direccion.cp}
                  onChange={(t) => f.set('direccion', { ...v.direccion, cp: t.replace(/\D/g, '').slice(0, 5) }, 'cp')}
                />
                <TextField {...field('direccion', 'ciudad')} label="Ciudad" value={v.direccion.ciudad} onChange={(t) => f.set('direccion', { ...v.direccion, ciudad: t }, 'ciudad')} />
              </div>
              <TextField {...field('direccion', 'estado')} label="Estado" value={v.direccion.estado} onChange={(t) => f.set('direccion', { ...v.direccion, estado: t }, 'estado')} />
              <TextField
                {...field('direccion', 'enlaceMapa')}
                label="Enlace de Google Maps"
                type="url"
                inputMode="url"
                value={v.direccion.enlaceMapa}
                onChange={(t) => f.set('direccion', { ...v.direccion, enlaceMapa: t }, 'enlaceMapa')}
              />
              {/^https:\/\/\S+$/.test(v.direccion.enlaceMapa.trim()) && (
                <a className="inline-flex min-h-11 items-center gap-1.5 self-start text-[0.875rem] text-em" href={v.direccion.enlaceMapa.trim()} target="_blank" rel="noopener noreferrer">
                  <Navigation aria-hidden className="size-4" /> Probar el enlace <ExternalLink aria-hidden className="size-4" />
                  <span className="sr-only">(se abre en otra pestaña)</span>
                </a>
              )}
            </>
          )}
          {hoja?.id === 'redes' && (
            <TextField {...field('redes', 'instagram')} label="Instagram" type="url" inputMode="url" value={v.redes.instagram} onChange={(t) => f.set('redes', { instagram: t }, 'instagram')} />
          )}
          {/* El error va solo (D-54): toma el lugar de lo de apoyo, sin cerrar la hoja; lo escrito se queda. */}
          {f.conflict ? (
            <ConflictNotice key={f.conflict.n} primary busy={f.saving} onReload={() => void f.loadLatest()} onForce={() => void guardar(true)} />
          ) : (
            <div role="alert">{f.barError && <Notice tone="err">{f.barError}</Notice>}</div>
          )}
        </form>
      </Sheet>
      {/* Con cambios sin guardar, salir de Estudio pregunta (4.8; duda 6); cerrar la hoja no pregunta: la ✕ es la respuesta y regresa sus grupos a lo guardado (D-69; crítica 1, 2026-12-15). */}
      <PreguntaAlSalir cambios={f.dirty} form={formRef} />
    </>
  );
}

function CambiarBoton({ titulo, onClick, ref }: { titulo: string; onClick: () => void; ref?: React.Ref<HTMLButtonElement> }) {
  return (
    // La liga de texto del dibujo (`c-tx`, p5-linea.js:117; libre-c.css:23: 14 px, subrayado fino) es `variant="link"` (4.4).
    <Button ref={ref} type="button" variant="link" className="shrink-0" onClick={onClick} aria-label={`Cambiar ${titulo.toLowerCase()}`}>
      <Pencil aria-hidden className="size-4" /> Cambiar
    </Button>
  );
}

/**
 * Un dato guardado (dibujo `dt5`: ícono en carbón en su círculo, etiqueta 13, valor 16; p5-linea.css:41-42,
 * libre-d.css:20-21; renglón b3-r de 64 con 12 entre piezas, p3-linea.css:44). La línea fina va solo entre datos
 * (`.b3-r+.b3-r`, p3-linea.css:45), no bajo la cabeza de la tarjeta. Un horario de dos turnos que no cabe en un renglón se
 * parte entre un turno y otro, no a media hora.
 */
function DatoFila({ icono, etiqueta, valor }: { icono: IconoDato; etiqueta: string; valor: string }) {
  const I = ICONOS[icono];
  const partes = valor.split(' · ');
  return (
    <div className="flex min-h-16 items-center gap-3 py-2 [&+&]:border-t [&+&]:border-line">
      <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-full bg-background shadow-[inset_0_0_0_1px_var(--line)]">
        <I className="size-5" />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-px">
        <span className="text-[0.8125rem] leading-[1.35] text-muted-ink">{etiqueta}</span>
        <b className="text-base leading-[1.3] font-medium [overflow-wrap:anywhere]">
          {partes.map((p, i) => (
            <Fragment key={i}>
              {i > 0 && ' '}
              <span className="inline-block">{i < partes.length - 1 ? `${p} ·` : p}</span>
            </Fragment>
          ))}
        </b>
      </span>
    </div>
  );
}
