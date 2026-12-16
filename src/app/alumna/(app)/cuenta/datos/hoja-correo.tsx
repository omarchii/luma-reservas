'use client';

import { useState, type FormEvent } from 'react';
import { confirmEmailChangeAction, requestEmailChangeAction } from '@/app/alumna/_acciones/correo';
import { AButton } from '@/components/alumna/button';
import { ASinInternet } from '@/components/alumna/button-error';
import { ET } from '@/components/alumna/et';
import { AField } from '@/components/alumna/field';
import { CorreoEntero } from '@/components/alumna/correo-entero';
import { PasoCodigo } from '@/components/alumna/paso-codigo';
import { ASheet, ASheetFooter, ASheetHeader } from '@/components/alumna/sheet';
import { EN_WHATSAPP } from '@/components/alumna/se-abre';
import { aTextLink } from '@/components/alumna/text-link';
import { CODE_NOT_ARRIVED, EMAIL_TAKEN } from '@/lib/alumna/auth-messages';
import { CORREO_INCOMPLETO, correoCompleto } from '@/lib/alumna/correo-valido';

type Props = {
  open: boolean;
  /** El correo con el que entra hoy: «Mientras, sigues entrando con…». */
  actual: string;
  /** El WhatsApp del estudio con el mensaje escrito, para «Escríbenos» junto a «Ese correo ya tiene una cuenta…». */
  waTomado: string | null;
  onClose: () => void;
  /** Ya cambió: la página cierra la hoja, se vuelve a leer y enseña el aviso con el correo nuevo. */
  onListo: (nuevo: string) => void;
};

/**
 * Mis datos › «Cambiar correo» (pantalla B, `.f2-ed.f2-co`): dos pasos en la misma hoja. En celular y tableta (`i-cor-*` de la
 * 4c), un renglón de apoyo por paso, a todo el ancho de la hoja en celular; con un error, el error va solo; sin las notas de
 * abajo, y el código como en Entrar. En la ventana de computadora (`h-win-cor-1280`), como el 2f.
 */
export function HojaCorreo({ open, actual, waTomado, onClose, onListo }: Props) {
  // El contenido se queda puesto mientras la hoja se va (Base UI la deja 500 ms): así no se vacía al bajar. `vez` sube
  // cada vez que se abre, para que empiece de cero en el primer paso.
  const [previo, setPrevio] = useState(open);
  const [vez, setVez] = useState(0);
  if (open !== previo) {
    setPrevio(open);
    if (open) setVez(vez + 1);
  }
  return (
    // 520 en computadora, con su ✕ («Tu correo nuevo», `h-win-*` de la 4c: la ventana normal).
    <ASheet open={open} onClose={onClose} size="dato">
      <CuerpoCorreo key={vez} actual={actual} waTomado={waTomado} onListo={onListo} />
    </ASheet>
  );
}

function Mientras({ actual, className }: { actual: string; className?: string }) {
  return (
    <p className={className}>
      Mientras, sigues entrando con <CorreoEntero correo={actual} fin="." className="font-medium text-ink" />
    </p>
  );
}

function CuerpoCorreo({ actual, waTomado, onListo }: Pick<Props, 'actual' | 'waTomado' | 'onListo'>) {
  const [paso, setPaso] = useState<'correo' | 'codigo'>('correo');
  const [nuevo, setNuevo] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sinRed, setSinRed] = useState(false);

  async function pedir(e: FormEvent) {
    e.preventDefault();
    if (enviando) return;
    const valor = nuevo.trim().toLowerCase();
    setError(null);
    setSinRed(false);
    if (!correoCompleto(valor)) {
      setError(CORREO_INCOMPLETO);
      return;
    }
    setEnviando(true);
    const result = await requestEmailChangeAction({ newEmail: valor }).catch(() => null);
    setEnviando(false);
    if (!result) return setSinRed(true);
    if (!result.ok) return setError(result.message);
    setNuevo(valor);
    setPaso('codigo');
  }

  if (paso === 'codigo') return <PasoCodigoCorreo nuevo={nuevo} actual={actual} waTomado={waTomado} onOtroCorreo={() => setPaso('correo')} onListo={onListo} />;
  return (
    <>
      <ASheetHeader
        compact
        leadAncho
        leadClassName={error || sinRed ? 'max-lg:hidden' : undefined}
        step={<p className={ET}>Mis datos</p>}
        title="Tu correo nuevo"
        lead={
          <>
            <span className="lg:hidden">Te mandamos un código para confirmarlo.</span>
            <span className="max-lg:hidden">Te mandamos un código a ese correo para confirmar que es tuyo.</span>
          </>
        }
      />
      {/* `.f2-edc`: 4 arriba y 8 abajo. */}
      <form id="correo-form" onSubmit={pedir} noValidate className="flex flex-col gap-3.5 pt-1 pb-2">
        <AField id="correo-nuevo" label="Tu correo nuevo" type="email" inputMode="email" autoComplete="email" autoCapitalize="none" spellCheck={false} placeholder="nombre@correo.com" maxLength={254} value={nuevo} onChange={(e) => setNuevo(e.target.value)} error={error ?? undefined} />
      </form>
      <ASheetFooter>
        <AButton type="submit" form="correo-form" block loading={enviando} failed={sinRed} aria-describedby={sinRed ? 'correo-falla' : undefined}>
          {enviando ? 'Enviando…' : 'Enviarme un código'}
        </AButton>
        {/* `.e2-err`: a todo el ancho y a la izquierda; «Mientras…» sigue al centro. */}
        {sinRed ? <ASinInternet id="correo-falla" className="w-full text-left" /> : null}
        {/* `.f2-mi`: al centro, 8 px más abajo. Solo en la ventana de computadora. */}
        <Mientras actual={actual} className="mt-2 text-center text-sm leading-[1.45] text-(--a-txt2) max-lg:hidden" />
      </ASheetFooter>
    </>
  );
}

function PasoCodigoCorreo({ nuevo, actual, waTomado, onOtroCorreo, onListo }: { nuevo: string; actual: string; waTomado: string | null; onOtroCorreo: () => void; onListo: (nuevo: string) => void }) {
  return (
    <PasoCodigo
      rotulo="Mis datos"
      titulo="Escribe tu código."
      correo={nuevo}
      confirmar={(otp) => confirmEmailChangeAction({ newEmail: nuevo, otp })}
      reenviar={() => requestEmailChangeAction({ newEmail: nuevo })}
      onListo={(data) => onListo(data.email)}
      onOtroCorreo={onOtroCorreo}
      // Al confirmar, alguien ya tenía ese correo: junto al error va «Escríbenos».
      extra={(mensaje) =>
        mensaje === EMAIL_TAKEN && waTomado ? (
          <a href={waTomado} target="_blank" rel="noreferrer" className={aTextLink}>
            {/* El texto escondido va dentro del `span`: `.a-lnk > span` lo volvería parte del renglón (A1 del C8). */}
            <span>
              Escríbenos{EN_WHATSAPP}
            </span>
          </a>
        ) : null
      }
      pc={{
        lead: (
          <>
            Lo mandamos a <CorreoEntero correo={nuevo} fin="." /> Se confirma solo al sexto número.
          </>
        ),
        // `.f2-no`: línea fina arriba, 16 px de margen, 14 de relleno y 6 entre renglones, al centro. Solo en la ventana de
        // computadora: en celular y tableta se quitaron (`i-cor-*`).
        pie: (
          <div className="mt-4 flex flex-col gap-1.5 border-t border-(--a-hair) pt-3.5 text-center text-sm leading-[1.45] text-(--a-txt2) max-lg:hidden">
            <Mientras actual={actual} />
            <p>{CODE_NOT_ARRIVED}</p>
          </div>
        ),
      }}
    />
  );
}
