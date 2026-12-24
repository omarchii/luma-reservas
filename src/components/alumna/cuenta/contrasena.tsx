'use client';

import { ChevronRight } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { createContext, useContext, useRef, useState, type ReactNode } from 'react';
import { confirmarCodigoContrasenaAction, guardarContrasenaAction, pedirCodigoContrasenaAction } from '@/app/alumna/_acciones/contrasena';
import { AvisoListo, type Aviso } from '@/components/alumna/aviso-listo';
import { HojaContrasena, type ResultadoGuardar } from '@/components/alumna/hoja-contrasena';
import { PasoCodigo } from '@/components/alumna/paso-codigo';
import { ASheet } from '@/components/alumna/sheet';
import { Spinner } from '@/components/publish/spinner';
import type { ActionResult } from '@/lib/action-result';
import { ALUMNA_NETWORK_ERROR } from '@/lib/alumna/auth-messages';
import { ENVIANDO_CODIGO, LISTO_CAMBIADA, LISTO_CREADA, PASE } from '@/lib/alumna/contrasena-textos';
import { CONTRASENA_ID, MENU } from '@/lib/alumna/menu';
import { GENERIC_ERROR, SERVER_ERROR } from '@/lib/messages';
import { cn } from '@/lib/utils';

/** El código ya salió, salió otra vez (el pase venció, `j-pas`) o no salió (`j-cod`, con su error). */
type Inicio = 'enviado' | 'reenviado' | { falla: string };
type Paso = { cual: 'codigo'; inicio: Inicio; n: number } | { cual: 'contrasena'; n: number };

type Ctx = { tiene: boolean; enviando: boolean; tocar: () => void };
const Contexto = createContext<Ctx | null>(null);

/**
 * Lo que dice la acción que manda el código, en los textos que el dibujo trae para cuando no salió (`j-cod-*`): sin
 * internet (la petición no llegó: el navegador la rechaza con `TypeError`), el servidor (respondió con un error, o la acción
 * cayó en el error genérico) o lo que diga la acción (demasiados códigos).
 */
async function pedirCodigo(): Promise<ActionResult<unknown>> {
  try {
    const r = await pedirCodigoContrasenaAction();
    return r.ok || r.message !== GENERIC_ERROR ? r : { ok: false, message: SERVER_ERROR };
  } catch (err) {
    return { ok: false, message: err instanceof TypeError ? ALUMNA_NETWORK_ERROR : SERVER_ERROR };
  }
}

/**
 * Tu cuenta › Contraseña (`k-cta-*` y `k-con-*` de la página 2 del acceso, aprobada en `1797328445-6973`; `j-pas-*` y
 * `j-cod-*` de «Faltaban», `1797332573-aaba`). Envuelve Tu cuenta: el renglón (celular y tableta) y la tarjeta del mosaico
 * (computadora) lo leen de aquí (`ContrasenaRenglon`), y aquí viven la hoja y el aviso de «Listo».
 *
 * Al tocar: el detalle dice «Enviando tu código…» con el giro de 18 y se manda el código. Salió: la hoja en el paso del
 * código. No salió: la hoja igual, con el error pegado a las casillas (`j-cod`, Decidido 8). Con el código bien, la misma
 * hoja pasa a la de la contraseña; al guardar, la hoja baja y sale el aviso. Si el pase venció mientras la escribía, se
 * manda otro código y la hoja regresa al paso del código («Te mandamos otro…», `j-pas`); con él bien, la contraseña vacía.
 */
export function ContrasenaCuenta({ tiene, correo, waCodigo, children }: { tiene: boolean; correo: string; /** WhatsApp con «no me llega el código». */ waCodigo: string | null; children: ReactNode }) {
  const router = useRouter();
  // Ya la guardó aquí: el renglón dice «Cambiarla» sin esperar a que se vuelva a leer la página.
  const [guardo, setGuardo] = useState(false);
  const tieneYa = tiene || guardo;
  const [enviando, setEnviando] = useState(false);
  const [open, setOpen] = useState(false);
  const [paso, setPaso] = useState<Paso>({ cual: 'codigo', inicio: 'enviado', n: 0 });
  // Crear o cambiar: se fija al abrir, para que no cambie mientras la hoja baja.
  const [modo, setModo] = useState<'crear' | 'cambiar'>('crear');
  const [guardando, setGuardando] = useState(false);
  const [aviso, setAviso] = useState<Aviso | null>(null);

  const alCodigo = (r: ActionResult<unknown>, bien: Inicio) => setPaso((p) => ({ cual: 'codigo', inicio: r.ok ? bien : { falla: r.message }, n: p.n + 1 }));

  async function tocar() {
    if (enviando || open) return;
    // Al abrir la hoja se quita el «Listo» de antes (caso 28 de Fable, como Mis datos).
    setAviso(null);
    setEnviando(true);
    const r = await pedirCodigo();
    setEnviando(false);
    setModo(tieneYa ? 'cambiar' : 'crear');
    alCodigo(r, 'enviado');
    setOpen(true);
  }

  /**
   * Guarda. Si el pase venció, antes de contestar se manda otro código: la hoja sigue en «Guardando…» mientras sale y
   * luego regresa al paso del código (`onPaseVencido`), sin un estado de en medio.
   */
  const otro = useRef<ActionResult<unknown> | null>(null);
  async function guardar(password: string): Promise<ResultadoGuardar> {
    const r = await guardarContrasenaAction({ password });
    if (r.ok) return { ok: true, creada: r.data.creada };
    if (r.field === PASE) otro.current = await pedirCodigo();
    return { ok: false, message: r.message, field: r.field };
  }

  const cerrar = () => {
    if (guardando) return false;
    setOpen(false);
  };

  return (
    <Contexto.Provider value={{ tiene: tieneYa, enviando, tocar }}>
      {children}
      {/* 520 en computadora con el aire de siempre (`gh-win-cor`, como «Tu correo nuevo»). La de la contraseña sube sobre el
          teclado y lleva 12 entre piezas (`.hoja.gk-pw{gap:12px}`); el código también sube, como el del caso 15 en Mis datos
          (sesión 4, 2026-12-16). */}
      <ASheet open={open} onClose={cerrar} size="dato" teclado className={paso.cual === 'contrasena' ? '[--a-hueco:12px]' : undefined}>
        {paso.cual === 'codigo' ? (
          <PasoCodigo
            key={paso.n}
            rotulo="Tu cuenta"
            titulo="Escribe tu código."
            correo={correo}
            inicio={paso.inicio}
            waCodigo={waCodigo}
            avisoConWhatsApp
            confirmar={(otp) => confirmarCodigoContrasenaAction({ otp })}
            // Sin internet al pedir otro: `null`, como en Mis datos (el aviso va bajo las ligas, o en lugar del de `j-cod`).
            reenviar={async () => {
              const r = await pedirCodigo();
              return r.ok || r.message !== ALUMNA_NETWORK_ERROR ? r : null;
            }}
            onListo={() => setPaso((p) => ({ cual: 'contrasena', n: p.n + 1 }))}
          />
        ) : (
          <HojaContrasena
            key={paso.n}
            rotulo="Tu cuenta"
            modo={modo}
            email={correo}
            onGuardar={guardar}
            onGuardando={setGuardando}
            onPaseVencido={() => alCodigo(otro.current ?? { ok: false, message: SERVER_ERROR }, 'reenviado')}
            onListo={(creada) => {
              setOpen(false);
              setGuardo(true);
              setAviso({ texto: creada ? LISTO_CREADA : LISTO_CAMBIADA, n: Date.now() });
              router.refresh();
            }}
          />
        )}
      </ASheet>
      <AvisoListo aviso={aviso} onClose={() => setAviso(null)} />
    </Contexto.Provider>
  );
}

function useContrasena(): Ctx {
  const ctx = useContext(Contexto);
  if (!ctx) throw new Error('ContrasenaRenglon va dentro de <ContrasenaCuenta>');
  return ctx;
}

/**
 * El giro del dibujo (`.girando`): un arco abierto, sin pista, que da la vuelta en 0.8 s (2.4 s con «reducir movimiento»).
 * También el del renglón «Correo» de Mis datos mientras sale el código al correo de hoy (caso 15).
 */
export const GIRO = 'size-[18px] border-2 border-current border-r-transparent [animation-duration:.8s] motion-reduce:[animation-duration:2.4s]!';

/**
 * El renglón «Contraseña» de Tu cuenta: `fila` en la lista del celular y la tableta (la misma pieza que sus vecinos, 72 de
 * alto) y `tarjeta` en el mosaico de computadora (la primera). Detalle «Crear una» o «Cambiarla»; mientras sale el código,
 * «Enviando tu código…» con el giro en el lugar del ícono, y no se toca (`aria-busy`). Las clases de la pieza las da quien
 * la pinta, las mismas de sus vecinas. Lo pinta quien recorre el menú, en el lugar del renglón `CONTRASENA_ID`.
 */
export function ContrasenaRenglon({ como, className }: { como: 'fila' | 'tarjeta'; className: string }) {
  const { tiene, enviando, tocar } = useContrasena();
  // El título y el ícono, del renglón de MENU (el ícono no puede llegar del servidor: es un componente).
  const item = MENU.find((i) => i.id === CONTRASENA_ID);
  if (!item) return null;
  const detalle = enviando ? <span role="status">{ENVIANDO_CODIGO}</span> : tiene ? 'Cambiarla' : 'Crear una';
  const icono = enviando ? <Spinner className={GIRO} /> : <item.icon className="size-5" strokeWidth={1.6} />;
  return (
    <button type="button" onClick={tocar} aria-busy={enviando || undefined} className={cn(className, 'w-full text-left', enviando && 'cursor-default')}>
      {como === 'fila' ? (
        <>
          <span aria-hidden className="grid w-6 shrink-0 place-items-center">
            {icono}
          </span>
          <span className="flex min-w-0 flex-1 flex-col gap-px">
            <span className="font-medium">{item.title}</span>
            <span className="truncate text-sm leading-[1.45] text-(--a-txt2)">{detalle}</span>
          </span>
          <ChevronRight aria-hidden className="size-[18px] shrink-0 text-(--a-txt2)" strokeWidth={1.6} />
        </>
      ) : (
        <>
          <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-full bg-background">
            {icono}
          </span>
          <span className="flex min-w-0 flex-col gap-0.5">
            <b className="font-medium">{item.title}</b>
            <span className="text-sm leading-[1.35] text-(--a-txt2)">{detalle}</span>
          </span>
        </>
      )}
    </button>
  );
}
