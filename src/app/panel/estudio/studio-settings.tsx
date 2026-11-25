'use client';

import { ExternalLink, Eye, Lock } from 'lucide-react';
import { useRef, useState } from 'react';
import { toast } from 'sonner';
import { ConflictNotice } from '@/components/conflict-notice';
import { Notice } from '@/components/kit/notice';
import { PageHead } from '@/components/kit/page-head';
import { Pill } from '@/components/kit/pill';
import { Sheet } from '@/components/kit/sheet';
import { LimitedField, isFormOverLimit } from '@/components/limited-field';
import { UnpublishedNote } from '@/components/publish/unpublished-note';
import { useSaveBar } from '@/components/shell/save-bar-context';
import { SAVED_FOR_PUBLISH } from '@/lib/messages';
import { PhoneField } from '@/components/phone-field';
import { TextField } from '@/components/text-field';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { WebContact, type WebContactField } from '@/components/web-preview/contact';
import { WebHours } from '@/components/web-preview/hours';
import { WEB_PHONE } from '@/components/web-preview/web-scope';
import { TEXT_LIMITS } from '@/lib/content/limits';
import { digitsOf } from '@/lib/phone';
import type { SettingKey } from '@/lib/settings/schemas';
import { HoursCard } from './hours-card';
import { fieldId, useStudioForm, type Initial, type Values } from './use-studio-form';

type Form = ReturnType<typeof useStudioForm>;

/** Las tarjetas de la pantalla, en orden, y los grupos de ajustes de cada una. */
const SECTIONS = [
  { id: 'contacto', keys: ['contacto'] },
  { id: 'direccion', keys: ['direccion'] },
  { id: 'redes', keys: ['redes', 'reservas'] },
] as const satisfies readonly { id: string; keys: readonly SettingKey[] }[];
type SectionId = (typeof SECTIONS)[number]['id'];

const afterPaint = (fn: () => void) => requestAnimationFrame(() => requestAnimationFrame(fn));

export function StudioSettings({ initial, canEdit }: { initial: Initial; canEdit: boolean }) {
  const f = useStudioForm(initial, canEdit);
  const formRef = useRef<HTMLFormElement>(null);
  const bar = useSaveBar({ dirty: f.dirty, saving: f.saving, error: f.barError, onSave: () => f.save(), onDiscard: f.discard, form: formRef });
  const [previewOpen, setPreviewOpen] = useState(false);

  // La primera tarjeta con cambio ajeno: su aviso es el que se anuncia y toma el foco.
  const firstClash = f.conflict ? SECTIONS.find((s) => s.keys.some((k) => f.conflict!.keys.includes(k)))?.id : undefined;

  // "Guardar lo mío": si algo se pasó de su límite, el envío normal lo avisa y lleva el foco ahí.
  async function force() {
    if (isFormOverLimit(formRef.current)) return formRef.current!.requestSubmit();
    const section = firstClash;
    const ok = await f.save(true);
    if (ok) toast.success(SAVED_FOR_PUBLISH);
    // Cuando ya se pintó: si quedó guardado, al título de la tarjeta (el aviso se fue); si no, al dato por corregir.
    afterPaint(() => {
      const target = ok
        ? document.getElementById(`${section ?? 'contacto'}-title`)
        : (document.querySelector<HTMLElement>('main [aria-invalid="true"]') ?? document.querySelector<HTMLElement>('main [data-savebar-focus]'));
      target?.focus();
    });
  }
  const conflictFor = (id: SectionId) => {
    const keys = SECTIONS.find((s) => s.id === id)!.keys;
    return f.conflict && keys.some((k) => f.conflict!.keys.includes(k)) ? (
      <ConflictNotice key={f.conflict.n} primary={firstClash === id} busy={f.saving} onReload={() => void f.loadLatest()} onForce={() => void force()} />
    ) : null;
  };

  const field = (key: SettingKey, name: string) => {
    const id = fieldId(key, name);
    return { id, readOnly: !canEdit, busy: f.saving, error: f.errors[id], onBlur: () => f.blur(key, name) };
  };
  const v = f.values;

  // "Es el mismo número": mientras esté prendido, el WhatsApp sigue al teléfono. Al apagarlo se queda el que había, para cambiarlo.
  const [splitNumbers, setSplitNumbers] = useState(false);
  const sameNumber = !splitNumbers && digitsOf(v.contacto.telefono) === v.contacto.whatsapp;
  function toggleSameNumber(on: boolean) {
    setSplitNumbers(!on);
    if (on) f.set('contacto', { ...v.contacto, whatsapp: digitsOf(v.contacto.telefono) }, 'whatsapp');
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHead
        eyebrow="Tu página"
        title="Datos del"
        highlight="estudio"
        description="Lo que ven tus alumnas para encontrarte y escribirte."
        actions={
          <Button type="button" variant="secondary" className="lg:hidden" onClick={() => setPreviewOpen(true)}>
            <Eye aria-hidden /> Ver cómo se ve
          </Button>
        }
      />
      <div className="empty:hidden">
        <UnpublishedNote canEdit={canEdit} area="estudio" />
      </div>
      {!canEdit && (
        <Notice tone="info" icon={Lock}>
          Solo puedes ver estos datos. Para cambiarlos, pídele acceso a gerencia.
        </Notice>
      )}
      {f.errorCount > 0 && (
        <Notice tone="err">
          <p className="font-medium">{f.errorCount === 1 ? 'Hay 1 dato por corregir antes de guardar.' : `Hay ${f.errorCount} datos por corregir antes de guardar.`}</p>
          <p>Te lo marcamos abajo; en cuanto quede bien, el aviso se va.</p>
        </Notice>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_400px] lg:items-start lg:gap-8">
        <form ref={formRef} noValidate onSubmit={bar.onSubmit} className="flex min-w-0 flex-col gap-4 lg:gap-5">
          <Section id="contacto" title="Contacto" notice={conflictFor('contacto')}>
            <div className="grid grid-cols-1 gap-[18px] lg:grid-cols-2">
              <PhoneField
                {...field('contacto', 'telefono')}
                label="Teléfono"
                value={v.contacto.telefono}
                onChange={(t) => f.set('contacto', { ...v.contacto, telefono: t, ...(sameNumber && { whatsapp: digitsOf(t) }) }, 'telefono')}
              />
              <div className="flex flex-col gap-2">
                {sameNumber ? (
                  <>
                    <p className="text-[15px] leading-snug font-medium">WhatsApp</p>
                    <p className="flex h-12 items-center rounded-(--r-m) bg-sunk px-4 text-muted-foreground tabular-nums">{v.contacto.telefono}</p>
                  </>
                ) : (
                  <PhoneField
                    {...field('contacto', 'whatsapp')}
                    label="WhatsApp"
                    value={v.contacto.whatsapp}
                    onChange={(t) => f.set('contacto', { ...v.contacto, whatsapp: digitsOf(t) }, 'whatsapp')}
                  />
                )}
                {canEdit && (
                  <label className="flex min-h-11 cursor-pointer items-center gap-3 self-start">
                    <Switch checked={sameNumber} onCheckedChange={toggleSameNumber} />
                    Es el mismo número
                  </label>
                )}
              </div>
              <TextField
                {...field('contacto', 'correo')}
                label="Correo"
                type="email"
                inputMode="email"
                value={v.contacto.correo}
                onChange={(t) => f.set('contacto', { ...v.contacto, correo: t }, 'correo')}
              />
            </div>
          </Section>

          <Section id="direccion" title="Dirección" description="La escribes una vez y sale igual en tu página, en Google y en los correos." notice={conflictFor('direccion')}>
            <LimitedField
              {...field('direccion', 'direccion')}
              label="Calle y local"
              multiline
              max={TEXT_LIMITS.address}
              value={v.direccion.direccion}
              onChange={(t) => f.set('direccion', { ...v.direccion, direccion: t }, 'direccion')}
            />
            <div className="grid grid-cols-1 gap-[18px] sm:grid-cols-3">
              <TextField
                {...field('direccion', 'cp')}
                label="Código postal"
                inputMode="numeric"
                value={v.direccion.cp}
                onChange={(t) => f.set('direccion', { ...v.direccion, cp: t.replace(/\D/g, '').slice(0, 5) }, 'cp')}
              />
              <TextField {...field('direccion', 'ciudad')} label="Ciudad" value={v.direccion.ciudad} onChange={(t) => f.set('direccion', { ...v.direccion, ciudad: t }, 'ciudad')} />
              <TextField {...field('direccion', 'estado')} label="Estado" value={v.direccion.estado} onChange={(t) => f.set('direccion', { ...v.direccion, estado: t }, 'estado')} />
            </div>
            <div className="flex flex-col gap-2">
              <TextField
                {...field('direccion', 'enlaceMapa')}
                label="Enlace de Google Maps"
                type="url"
                inputMode="url"
                value={v.direccion.enlaceMapa}
                onChange={(t) => f.set('direccion', { ...v.direccion, enlaceMapa: t }, 'enlaceMapa')}
                hint="Es a donde lleva el botón “Cómo llegar”. En Google Maps: busca el estudio, toca Compartir y copia el enlace."
              />
              {/^https:\/\/\S+$/.test(v.direccion.enlaceMapa.trim()) && (
                <a className="inline-flex min-h-11 items-center gap-1.5 self-start text-em underline underline-offset-4" href={v.direccion.enlaceMapa.trim()} target="_blank" rel="noopener noreferrer">
                  Probar enlace <ExternalLink aria-hidden className="size-4" />
                  <span className="sr-only">(se abre en otra pestaña)</span>
                </a>
              )}
            </div>
          </Section>

          <Section id="horario" title="Horario" description="Cuándo abre el estudio. El horario de clases se cambia en otra sección.">
            <HoursCard rows={v.horario.renglones} canEdit={canEdit} saving={f.saving} save={f.saveHours} load={f.loadHours} />
          </Section>

          <Section id="redes" title="Redes y reservas" notice={conflictFor('redes')}>
            <div className="grid grid-cols-1 gap-[18px] lg:grid-cols-2">
              <TextField
                {...field('redes', 'instagram')}
                label="Instagram"
                type="url"
                inputMode="url"
                value={v.redes.instagram}
                onChange={(t) => f.set('redes', { instagram: t }, 'instagram')}
                hint="El enlace completo, por ejemplo https://instagram.com/lumapilates.cun. Déjalo vacío para no mostrarlo."
              />
              <TextField
                {...field('reservas', 'enlaceReservas')}
                label="Enlace para reservar"
                type="url"
                inputMode="url"
                value={v.reservas.enlaceReservas}
                onChange={(t) => f.set('reservas', { enlaceReservas: t }, 'enlaceReservas')}
                hint="A donde lleva “Reserva tu clase”."
              />
            </div>
          </Section>
        </form>

        <aside aria-label="Vista previa" className="hidden lg:sticky lg:top-6 lg:block">
          <div className="mb-3 flex items-center justify-between gap-2.5">
            <p className="text-sm font-medium tracking-[.16em] text-muted-foreground uppercase">Así se ve en tu página</p>
            <Pill tone="ok">
              <span aria-hidden className="size-2 rounded-full bg-current" />
              En vivo
            </Pill>
          </div>
          <Preview values={v} flash={f.flash} />
          <p className="mt-3 text-base text-muted-foreground">Se actualiza mientras escribes. Nada sale en lumapilates.mx hasta que publiques.</p>
        </aside>
      </div>

      <Sheet open={previewOpen} onOpenChange={setPreviewOpen} title="Así se ve en tu página">
        <Preview values={v} flash={f.flash} />
        <p className="mt-3 text-base text-muted-foreground">Nada sale en lumapilates.mx hasta que publiques.</p>
      </Sheet>
    </div>
  );
}

function Section({ id, title, description, notice, children }: { id: string; title: string; description?: string; notice?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section aria-labelledby={`${id}-title`} className="flex flex-col gap-[18px] rounded-lg bg-surface p-5 shadow-[0_0_0_1px_var(--line)] lg:p-6">
      <div className="flex flex-col gap-1">
        <h2 id={`${id}-title`} tabIndex={-1} className="text-[22px] outline-none">
          {title}
        </h2>
        {description && <p className="text-base text-muted-foreground">{description}</p>}
      </div>
      {notice}
      {children}
    </section>
  );
}

/** El navegador de mentiras con la página de Contacto y el pie (fieles a la web), con destello en lo que cambió. */
function Preview({ values, flash }: { values: Values; flash: Form['flash'] }) {
  const changed = flash.changed as WebContactField[];
  const horario = { renglones: values.horario.renglones.filter((r) => r.dias.trim() || r.horas.trim()) };
  return (
    <div className="overflow-hidden rounded-lg bg-[#f9f3e8] shadow-[var(--shadow),0_0_0_1px_var(--line)]">
      <div aria-hidden className="flex items-center gap-2 bg-[#efe7d6] px-3.5 py-2.5 text-sm font-medium text-[#5b524a]">
        <i className="size-[9px] rounded-full bg-[#c5bcaa]" />
        <i className="size-[9px] rounded-full bg-[#c5bcaa]" />
        <i className="size-[9px] rounded-full bg-[#c5bcaa]" />
        <span className="ml-2 inline-flex items-center gap-1.5">
          <Lock className="size-3.5" />
          lumapilates.mx
        </span>
      </div>
      <WebContact viewport={WEB_PHONE} contacto={values.contacto} direccion={values.direccion} horario={horario} changed={changed} flashKey={flash.key} />
      <WebHours viewport={WEB_PHONE} horario={horario} changed={changed.filter((c) => c === 'renglones')} flashKey={flash.key} />
    </div>
  );
}
