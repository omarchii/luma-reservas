'use client';

import { useState, type FormEvent } from 'react';
import { confirmEmailChangeAction, confirmarCodigoDeHoyAction, pedirCodigoDeHoyAction, requestEmailChangeAction } from '@/app/alumna/_acciones/correo';
import { AButton } from '@/components/alumna/button';
import { ASinInternet } from '@/components/alumna/button-error';
import { ET } from '@/components/alumna/et';
import { AField } from '@/components/alumna/field';
import { CorreoEntero } from '@/components/alumna/correo-entero';
import { PasoCodigo, SesionCerrada } from '@/components/alumna/paso-codigo';
import { ASheet, ASheetFooter, ASheetHeader } from '@/components/alumna/sheet';
import { EN_WHATSAPP } from '@/components/alumna/se-abre';
import { aTextLink } from '@/components/alumna/text-link';
import type { ActionResult } from '@/lib/action-result';
import { ALUMNA_NETWORK_ERROR, CODE_NOT_ARRIVED, EMAIL_TAKEN } from '@/lib/alumna/auth-messages';
import { CORREO_INCOMPLETO, correoCompleto } from '@/lib/alumna/correo-valido';
import { GENERIC_ERROR, SERVER_ERROR, SESSION_CLOSED } from '@/lib/messages';

/** Cómo abre el código al correo de hoy: salió (`enviado`) o no salió, con su error (`j-cod`). */
export type InicioDeHoy = 'enviado' | { falla: string };

/**
 * Manda el código al correo de hoy (caso 15) y lo dice en los textos del dibujo para cuando no salió, como Tu cuenta
 * (`contrasena.tsx`): sin internet (la petición no llegó: `TypeError`), el servidor (o el error genérico) o lo que diga la
 * acción (demasiados códigos). `pedido: false`: a la sesión ya no le falta (lo probó en otra pestaña) y no se mandó nada.
 */
export async function pedirCodigoDeHoy(): Promise<ActionResult<{ pedido: boolean }>> {
  try {
    const r = await pedirCodigoDeHoyAction();
    return r.ok || r.message !== GENERIC_ERROR ? r : { ok: false, message: SERVER_ERROR };
  } catch (err) {
    return { ok: false, message: err instanceof TypeError ? ALUMNA_NETWORK_ERROR : SERVER_ERROR };
  }
}

/**
 * Pide el código al correo nuevo. La pestaña se abrió antes de que esta sesión entrara con contraseña (en otra) y el servidor
 * dice que falta el código de hoy (`falta_codigo`): lo pide, y la hoja va a «Primero, tu código.» (`falta`, con su error si
 * no salió). Si al pedirlo ya no faltaba (otra pestaña lo probó mientras), pide el correo nuevo otra vez, una sola vez, y
 * sigue como si no hubiera faltado (T17-4). `result` null: no respondió (sin internet).
 */
export async function pedirCorreoNuevo(newEmail: string): Promise<{ falta: InicioDeHoy } | { result: ActionResult | null }> {
  const pedir = () => requestEmailChangeAction({ newEmail }).catch(() => null);
  const result = await pedir();
  if (!result || result.ok || result.code !== 'falta_codigo') return { result };
  const r = await pedirCodigoDeHoy();
  if (!r.ok) return { falta: { falla: r.message } };
  if (r.data.pedido) return { falta: 'enviado' };
  return { result: await pedir() };
}

type Props = {
  open: boolean;
  /** El correo con el que entra hoy: «Mientras, sigues entrando con…». */
  actual: string;
  /** El WhatsApp del estudio con el mensaje escrito, para «Escríbenos» junto a «Ese correo ya tiene una cuenta…». */
  waTomado: string | null;
  /**
   * Caso 15: la sesión entró con contraseña y la hoja abre en «Primero, tu código.» (el código al correo de hoy), ya pedido
   * por quien la abre; `null`, como hoy, en «Tu correo nuevo».
   */
  deHoy: InicioDeHoy | null;
  /** WhatsApp con el mensaje de «Ya no uso ese correo» (caso 15); sin WhatsApp del estudio, la liga no sale. */
  waViejo: string | null;
  /** WhatsApp con «no me llega el código», para «¿No te llega?» en los dos códigos. */
  waCodigo: string | null;
  /** El código de hoy salió bien: en esta sesión ya no se pide (vale toda la sesión). */
  onProbado: () => void;
  onClose: () => void;
  /** Ya cambió: la página cierra la hoja, se vuelve a leer y enseña el aviso con el correo nuevo. */
  onListo: (nuevo: string) => void;
};

/**
 * Mis datos › «Cambiar correo» (pantalla B, `.f2-ed.f2-co`): dos pasos en la misma hoja. En celular y tableta (`i-cor-*` de la
 * 4c), un renglón de apoyo por paso, a todo el ancho de la hoja en celular; con un error, el error va solo (en todos los anchos); sin las notas de
 * abajo, y el código como en Entrar. En la ventana de computadora (`h-win-cor-1280`), como el 2f.
 */
export function HojaCorreo({ open, actual, waTomado, deHoy, waViejo, waCodigo, onProbado, onClose, onListo }: Props) {
  // El contenido se queda puesto mientras la hoja se va (Base UI la deja 500 ms): así no se vacía al bajar. `vez` sube
  // cada vez que se abre, para que empiece de cero en el primer paso (el código de hoy, si lo pide, o «Tu correo nuevo»).
  const [previo, setPrevio] = useState(open);
  const [vez, setVez] = useState(0);
  const [paso, setPaso] = useState<Paso>('correo');
  // Cómo abre «Primero, tu código.»: lo que pidió quien abrió la hoja o, si el servidor dijo que falta al pedir el correo
  // nuevo (una pestaña de antes de entrar con contraseña en otra), lo que salió al pedirlo desde aquí.
  const [inicio, setInicio] = useState<InicioDeHoy | null>(deHoy);
  if (open !== previo) {
    setPrevio(open);
    if (open) {
      setVez(vez + 1);
      setPaso(deHoy ? 'deHoy' : 'correo');
      setInicio(deHoy);
    }
  }
  return (
    // 520 en computadora, con su ✕ («Tu correo nuevo», `h-win-*` de la 4c: la ventana normal). El código de hoy sube sobre
    // el teclado en celular (`gk15-kb` del caso 15: 12 abajo), y también el del correo nuevo (sesión 4, 2026-12-16).
    <ASheet open={open} onClose={onClose} size="dato" teclado={paso === 'deHoy' || paso === 'codigo'}>
      <CuerpoCorreo
        key={vez}
        paso={paso}
        setPaso={setPaso}
        actual={actual}
        waTomado={waTomado}
        deHoy={inicio}
        waViejo={waViejo}
        waCodigo={waCodigo}
        onFaltaCodigo={(i) => {
          setInicio(i);
          setPaso('deHoy');
        }}
        onProbado={() => {
          onProbado();
          setPaso('correo');
        }}
        onListo={onListo}
      />
    </ASheet>
  );
}

type Paso = 'deHoy' | 'correo' | 'codigo';

function Mientras({ actual, className }: { actual: string; className?: string }) {
  return (
    <p className={className}>
      Mientras, sigues entrando con <CorreoEntero correo={actual} fin="." className="font-medium text-ink" />
    </p>
  );
}

type CuerpoProps = Pick<Props, 'actual' | 'waTomado' | 'deHoy' | 'waViejo' | 'waCodigo' | 'onProbado' | 'onListo'> & {
  paso: Paso;
  setPaso: (p: Paso) => void;
  /** Al pedir el correo nuevo, el servidor dijo que falta el código de hoy: ya se pidió; la hoja va a «Primero, tu código.». */
  onFaltaCodigo: (inicio: InicioDeHoy) => void;
};

function CuerpoCorreo({ paso, setPaso, actual, waTomado, deHoy, waViejo, waCodigo, onFaltaCodigo, onProbado, onListo }: CuerpoProps) {
  const [nuevo, setNuevo] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sinRed, setSinRed] = useState(false);
  // Al mandar «Tu correo nuevo», la sesión ya se cerró: la hoja se vuelve «Tu sesión se cerró» (`gks4b`), como el código.
  const [sinSesion, setSinSesion] = useState(false);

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
    // Si falta el código de hoy, el botón sigue en «Enviando…» mientras sale; luego, el paso del dibujo (con su error si no
    // salió). Lo escrito se queda.
    const pedido = await pedirCorreoNuevo(valor);
    setEnviando(false);
    if ('falta' in pedido) return onFaltaCodigo(pedido.falta);
    const { result } = pedido;
    if (!result) return setSinRed(true);
    if (!result.ok && result.message === SESSION_CLOSED) return setSinSesion(true);
    if (!result.ok) return setError(result.message);
    setNuevo(valor);
    setPaso('codigo');
  }

  if (sinSesion) return <SesionCerrada rotulo="Mis datos" />;
  if (paso === 'deHoy') return <PasoCodigoDeHoy actual={actual} inicio={deHoy ?? 'enviado'} waViejo={waViejo} waCodigo={waCodigo} onProbado={onProbado} />;
  if (paso === 'codigo') return <PasoCodigoCorreo nuevo={nuevo} actual={actual} waTomado={waTomado} waCodigo={waCodigo} onOtroCorreo={() => setPaso('correo')} onListo={onListo} />;
  return (
    <>
      <ASheetHeader
        compact
        leadAncho
        leadClassName={error || sinRed ? 'hidden' : undefined}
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

function PasoCodigoCorreo({ nuevo, actual, waTomado, waCodigo, onOtroCorreo, onListo }: { nuevo: string; actual: string; waTomado: string | null; waCodigo: string | null; onOtroCorreo: () => void; onListo: (nuevo: string) => void }) {
  return (
    <PasoCodigo
      rotulo="Mis datos"
      titulo="Escribe tu código."
      correo={nuevo}
      waCodigo={waCodigo}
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

/**
 * Caso 15 (`gkc15` de la página 2 del acceso, versión `1797441101-f7b4`, aprobada el 2026-12-16): «Primero, tu código.», el
 * código al correo de hoy cuando la sesión entró con contraseña. La hoja del código de Tu cuenta (sin `pc`: en tableta y
 * computadora es la hoja del celular en su ventana, sin notas abajo), con «Ya no uso ese correo» en el lugar de «Escribir
 * otro correo». Con el código bien, la misma hoja pasa a «Tu correo nuevo»; la ✕ cierra sin cambiar nada (D-69).
 */
function PasoCodigoDeHoy({ actual, inicio, waViejo, waCodigo, onProbado }: { actual: string; inicio: InicioDeHoy; waViejo: string | null; waCodigo: string | null; onProbado: () => void }) {
  return (
    <PasoCodigo
      rotulo="Mis datos"
      titulo="Primero, tu código."
      correo={actual}
      inicio={inicio}
      waCodigo={waCodigo}
      confirmar={(otp) => confirmarCodigoDeHoyAction({ otp })}
      // Sin internet al pedir otro: `null`, como en Tu cuenta (el aviso va bajo las ligas, o en lugar del de `j-cod`).
      reenviar={async () => {
        const r = await pedirCodigoDeHoy();
        // Ya lo probó en otra pestaña: no se mandó nada y sigue en «Tu correo nuevo».
        if (r.ok && !r.data.pedido) onProbado();
        return r.ok || r.message !== ALUMNA_NETWORK_ERROR ? r : null;
      }}
      onListo={onProbado}
      liga={
        waViejo ? (
          <a href={waViejo} target="_blank" rel="noreferrer" className={aTextLink}>
            {/* El texto escondido va dentro del `span`: `.a-lnk > span` lo volvería parte del renglón (A1 del C8). */}
            <span>
              Ya no uso ese correo{EN_WHATSAPP}
            </span>
          </a>
        ) : null
      }
    />
  );
}
