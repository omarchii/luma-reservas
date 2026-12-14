'use client';

import { Bell, Pencil } from 'lucide-react';
import { useState, useTransition } from 'react';
import { FieldMessage } from '@/components/kit/field-message';
import { avisarListo } from '@/components/panel/listo';
import { BotonesHoja, HojaD33, Pie } from '@/components/panel/hoja-d33';
import { PhoneField } from '@/components/phone-field';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { describedBy } from '@/lib/aria-campo';
import { useVentana } from '@/lib/use-ventana';
import { NETWORK_ERROR } from '@/lib/messages';
import { cambiosDeDatos, campoDelError, datosDeLaFicha, type DatosACorregir } from '@/lib/panel/alumnas/secciones';
import { corregirDatosAction } from './actions';
import { useContextoDeAlumnas, type PropsDeHoja } from './contexto';
import { siRedirige } from '@/lib/panel/sin-sesion';

/*
 * «Corregir sus datos» (spec 7; la hoja de datos de `hojaFicha`, p2-linea.js:194-195): nombre y apellido en dos
 * columnas, el celular con su lada (las ladas de la app de la alumna) y el correo. Manda solo lo que cambió; sin
 * cambios, cierra. El error de un campo va en su campo y se lleva el renglón de apoyo (D-54); los demás, solos.
 * En celular, alta (el teclado no tapa los campos, b1-alta).
 */
type Errores = Partial<Record<keyof DatosACorregir, string>>;

export function HojaDatos({ open, onOpenChange }: PropsDeHoja<'datos'>) {
  const { ficha } = useContextoDeAlumnas();
  // Alta solo en celular, como el dibujo (`b1-alta` con `eq === 'cel'`, p2-linea.js:195; el usuario, 2026-12-12): desde 600
  // (ventana, D-66) mide lo que su contenido (el usuario, 2026-12-13).
  const ventana = useVentana();
  const [antes] = useState(() => (ficha ? datosDeLaFicha(ficha.alumna) : null));
  const [datos, setDatos] = useState<DatosACorregir>(() => antes ?? { name: '', lastName: '', phone: '', email: '' });
  const [errores, setErrores] = useState<Errores>({});
  const [error, setError] = useState<string | null>(null);
  const [guardando, empezar] = useTransition();
  if (!ficha || !antes) return null;
  const studentId = ficha.alumna.id;
  const cerrar = () => onOpenChange(false);

  const cambiar = (k: keyof DatosACorregir, v: string) => {
    setDatos((d) => ({ ...d, [k]: v }));
    setErrores((e) => {
      const sigue = { ...e };
      delete sigue[k];
      return sigue;
    });
    setError(null);
  };

  const guardar = () => {
    const cambios = cambiosDeDatos(antes, datos);
    if (Object.keys(cambios).length === 0) return cerrar();
    // Con cada intento: dos fallos seguidos con el mismo texto se vuelven a mecer y a anunciar.
    setError(null);
    setErrores({});
    empezar(async () => {
      let r: Awaited<ReturnType<typeof corregirDatosAction>>;
      try {
        r = await corregirDatosAction({ studentId, ...cambios });
      } catch (e) {
        await siRedirige(e); // la sesión vencida no es falta de red (bloque 12)
        setError(NETWORK_ERROR);
        return;
      }
      if (r.ok) {
        avisarListo('Listo. Se guardaron sus datos.');
        cerrar();
        return;
      }
      // «Ese correo ya es de otra alumna.» (`CORREO_EXISTE`, campo `email`) y los de zod van en su campo.
      const campo = campoDelError(r.field);
      if (campo) setErrores({ [campo]: r.message });
      else setError(r.message);
    });
  };

  const hayErrorDeCampo = Object.values(errores).some(Boolean);
  return (
    <HojaD33
      open={open}
      onOpenChange={onOpenChange}
      alta={ventana !== true}
      icono={<Pencil />}
      titulo="Corregir sus datos"
      // Trae «Cancelar»: sin ✕ (D-67; `d-hoja`). Mientras guarda, ni ✕ ni «Cancelar».
      error={error}
      apoyo={
        hayErrorDeCampo
          ? []
          : [
              // Le llega un aviso a otra persona (spec 3). El servidor avisa al correo de antes (alumna-datos.ts, corregirDatos).
              <Pie key="correo" icono={<Bell />}>
                Si cambias su correo, le avisamos al de antes.
              </Pie>,
            ]
      }
      botones={
        <BotonesHoja
          principal={
            <Button loading={guardando} onClick={guardar}>
              {guardando ? 'Guardando…' : 'Guardar'}
            </Button>
          }
          // Mientras guarda, sin «Cancelar» (D-67; `d-hoja`, «Guardando»).
          secundario={
            guardando ? undefined : (
              <Button variant="outline" onClick={cerrar}>
                Cancelar
              </Button>
            )
          }
        />
      }
    >
      {/* `.fo` y `.par` (lo apartado, linea.css:155-156): 14 entre campos; nombre y apellido en dos columnas con 10. */}
      <div className="flex flex-col gap-3.5">
        <div className="grid grid-cols-2 gap-2.5">
          <Campo id="datos-nombre" etiqueta="Nombre" valor={datos.name} error={errores.name} alCambiar={(v) => cambiar('name', v)} />
          <Campo id="datos-apellido" etiqueta="Apellido" valor={datos.lastName} error={errores.lastName} alCambiar={(v) => cambiar('lastName', v)} />
        </div>
        <PhoneField id="datos-celular" label="Celular" value={datos.phone} onChange={(v) => cambiar('phone', v)} error={errores.phone} />
        <Campo id="datos-correo" etiqueta="Correo" tipo="email" valor={datos.email} error={errores.email} alCambiar={(v) => cambiar('email', v)} />
      </div>
    </HojaD33>
  );
}

/** Un campo de la línea (c-cp, libre-c.css:111-116) con su error debajo (`FieldMessage`, en tierra y se mece una vez). */
function Campo({ id, etiqueta, valor, error, alCambiar, tipo = 'text' }: { id: string; etiqueta: string; valor: string; error?: string; alCambiar: (v: string) => void; tipo?: 'text' | 'email' }) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <Label htmlFor={id}>{etiqueta}</Label>
      <Input
        id={id}
        type={tipo}
        inputMode={tipo === 'email' ? 'email' : undefined}
        autoComplete="off"
        value={valor}
        onChange={(e) => alCambiar(e.target.value)}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(error && `${id}-error`)}
      />
      <FieldMessage id={`${id}-error`}>{error}</FieldMessage>
    </div>
  );
}
