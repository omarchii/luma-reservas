'use client';

import { UserRound } from 'lucide-react';
import { useRef, useState } from 'react';
import { toast } from 'sonner';
import { BotonGuardar, PreguntaAlSalir } from '@/components/kit/guardar';
import { LIGA, RenglonDato } from '@/components/kit/renglon-dato';
import { Sheet } from '@/components/kit/sheet';
import { LimitedField } from '@/components/limited-field';
import { Button } from '@/components/ui/button';
import { NETWORK_ERROR } from '@/lib/messages';
import { setMyNameAction } from './actions';
import { guardarConTeclas } from './teclas';

/** Cuenta › Tus datos › Nombre, en la hoja «Cambiar tu nombre». Cambia el nombre de la cuenta; la ficha del equipo sigue igual. */
export function NameForm({ initial, onSaved, onCancel }: { initial: string; onSaved?: (name: string) => void; onCancel?: () => void }) {
  const [name, setName] = useState(initial);
  const [saved, setSaved] = useState(initial);
  const [error, setError] = useState<string | undefined>();
  const [pending, setPending] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const changed = name.trim() !== saved.trim() && name.trim() !== '';

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (pending || !changed) return;
    setPending(true);
    setError(undefined);
    try {
      const r = await setMyNameAction(name);
      if (r.ok) {
        setSaved(r.data);
        setName(r.data);
        toast.success(`Listo, tu nombre quedó como ${r.data}.`);
        onSaved?.(r.data);
      } else {
        setError(r.message);
      }
    } catch {
      toast.error(NETWORK_ERROR);
    } finally {
      setPending(false);
    }
  }

  return (
    <form
      ref={formRef}
      onSubmit={onSubmit}
      onKeyDown={(e) => guardarConTeclas(e, () => formRef.current?.requestSubmit(), changed && !pending)}
      noValidate
      aria-label="Cambiar tu nombre"
      className="flex flex-col gap-4"
    >
      <LimitedField
        id="c-n"
        label="Nombre"
        value={name}
        onChange={(v) => {
          setName(v);
          setError(undefined);
        }}
        quiet
        max={60}
        overMessage="Tu nombre puede tener hasta 60 letras."
        error={error}
        busy={pending}
        required
      />
      <div className="flex flex-wrap gap-2.5">
        {/* `contents`: el botón se acomoda en la fila de la hoja, no al centro de la pantalla. */}
        <BotonGuardar cambios={changed} guardando={pending} texto="Guardar nombre" className="contents" />
        <Button type="button" variant="outline" onClick={onCancel} disabled={pending}>
          No, dejarlo así
        </Button>
      </div>
      <PreguntaAlSalir cambios={changed} form={formRef} />
    </form>
  );
}

/** Cuenta › Tus datos › Nombre: el renglón y, al tocar «Cambiar», la hoja «Cambiar tu nombre». En «Ver como», solo se ve. */
export function NombreRenglon({ initial, readOnly }: { initial: string; readOnly: boolean }) {
  const [nombre, setNombre] = useState(initial);
  const [abierta, setAbierta] = useState(false);
  return (
    <>
      <RenglonDato
        icono={<UserRound />}
        etiqueta="Nombre"
        titulo={nombre}
        accion={
          readOnly ? undefined : (
            <button type="button" className={LIGA} aria-label="Cambiar tu nombre" onClick={() => setAbierta(true)}>
              Cambiar
            </button>
          )
        }
      />
      {!readOnly && (
        <Sheet open={abierta} onOpenChange={setAbierta} title="Cambiar tu nombre">
          <NameForm
            initial={nombre}
            onSaved={(n) => {
              setNombre(n);
              setAbierta(false);
            }}
            onCancel={() => setAbierta(false)}
          />
        </Sheet>
      )}
    </>
  );
}
