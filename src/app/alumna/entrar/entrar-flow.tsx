'use client';

import { useEffect, useRef, useState, type ComponentType, type ReactNode } from 'react';
import { SinEntrarProvider } from '@/components/alumna/sin-entrar';
import { ASheet, type ASheetSize } from '@/components/alumna/sheet';
import { alumnaAuthClient } from '@/lib/alumna-auth-client';
import { ALUMNA_NETWORK_ERROR, type GoogleError } from '@/lib/alumna/auth-messages';
import { NO_SE_GUARDO } from '@/lib/alumna/contrasena-textos';
import type { FirstTimeStep } from '@/lib/alumna/first-time';
import type { InApp } from '@/lib/alumna/in-app';
import { guardarContrasenaAction } from '../_acciones/contrasena';
import { entryStateAction } from '../_acciones/entrada';
import { CodeStep } from './code-step';
import { ConoceteStep } from './conocete-step';
import { CrearCuentaStep } from './crear-cuenta-step';
import { EmailStep } from './email-step';
import { InAppStep } from './in-app-step';
import { ProfileStep } from './profile-step';

export type Account = {
  email: string;
  name: string;
  lastName: string;
  /** Ya aceptó Términos y Privacidad: Tus datos no le enseña la casilla. */
  terminosAceptados: boolean;
};

/** Lo que recibe la pantalla de un paso de la primera vez. */
export type StepScreenProps = {
  step: FirstTimeStep;
  account: Account;
  /** A dónde va al terminar (ya revisado con safeReturn). */
  next: string;
  /** El texto del permiso de salud (Conócete). */
  consentText: string;
  /** La versión de Términos y Privacidad que se enseñó al cargar Entrar: Tus datos la manda al aceptarlos con la casilla. */
  termsVersion: string;
  /** Terminó su paso: pregunta qué sigue. */
  onDone: () => Promise<void>;
  /** «Usar otro correo»: cierra la sesión y vuelve a Entrar. */
  onLeave: () => Promise<void>;
};

/**
 * La pantalla y el ancho de ventana de cada paso de la primera vez (src/lib/alumna/first-time.ts).
 * **El 3 agrega aquí «plan»** (Elige tu plan y Pago).
 */
export const STEP_SCREENS: Record<string, { size: ASheetSize; Screen: ComponentType<StepScreenProps> }> = {
  // «¿Cómo te llamas?» en 560, la misma ventana de Conócete (`h-nom-1280` de la 4c; antes 440).
  datos: { size: 'lg', Screen: ProfileStep },
  conocete: { size: 'lg', Screen: ConoceteStep },
};

/**
 * `crear`: «Crea tu cuenta», con el correo que llevaba escrito en Entrar; `inicial` al regresar del código con la ✕ (el
 * paso 2 con lo que había escrito); `enfocado` al regresar con «Cambiar correo» (el paso 1 con el correo enfocado).
 * `codigo`: `desde: 'crear'` si lo mandó el paso 2 de «Crea tu cuenta» (al regresar, vuelve ahí).
 * `contrasena`: la hoja «Crea tu contraseña» (rótulo «Ya entraste»; la pinta la T10 del acceso). Tras el código de «Crea tu
 * cuenta», si la contraseña no se guardó (Decidido 5): llega con ella en los dos campos y su error; al guardar o con la ✕,
 * sigue al alta (`despues: 'alta'`).
 */
type View =
  | { kind: 'correo' }
  | { kind: 'crear'; email: string; inicial?: { paso: 2; password: string }; enfocado?: true }
  | { kind: 'codigo'; desde?: 'crear' }
  | { kind: 'contrasena'; modo: 'crear' | 'cambiar'; despues: 'alta'; inicial?: { password: string; error: string; campo?: 'p1' | 'boton' } }
  | { kind: 'paso'; step: FirstTimeStep };

type Props = {
  next: string;
  google: boolean;
  inApp: InApp;
  /** Regresó de Google con un error: su cuenta está en pausa o Google falló. */
  googleError: GoogleError;
  /** Los dígitos del WhatsApp del estudio (para «Escribir por WhatsApp» si su cuenta está en pausa). */
  whatsapp: string | null;
  /** Ya tiene sesión y le falta un paso: empieza en ese paso. */
  start: { account: Account; step: FirstTimeStep } | null;
  /** El horario sin cuenta, que se ve detrás. */
  backdrop: ReactNode;
  consentText: string;
  termsVersion: string;
};

export function EntrarFlow({ next, google, inApp, googleError: googleErrorAtLoad, whatsapp, start, backdrop, consentText, termsVersion }: Props) {
  // El aviso de Google solo sale al regresar de Google; al pedir un código ya no vuelve.
  const [googleError, setGoogleError] = useState(googleErrorAtLoad);
  const [view, setView] = useState<View>(start ? { kind: 'paso', step: start.step } : { kind: 'correo' });
  // Dentro de Instagram o Facebook, primero «Ábrela en tu navegador»; si prefiere seguir aquí, pasa al correo.
  const [stayHere, setStayHere] = useState(false);
  const [email, setEmail] = useState(start?.account.email ?? '');
  const [account, setAccount] = useState<Account>(start?.account ?? { email: '', name: '', lastName: '', terminosAceptados: false });
  // La contraseña del paso 2 de «Crea tu cuenta» (Decidido en el plan 19): en la memoria, no en lo que se pinta, hasta que
  // se guarda tras el código o ella la deja (la ✕ de la hoja de la contraseña, «Cambiar» o regresar a Entrar).
  const pendiente = useRef<string | null>(null);
  // El código está entrando (el «Entrando…» del paso del código, con el guardado de la contraseña tras él, que puede tardar
  // unos segundos): mientras, la hoja no se cierra, como la de la contraseña mientras guarda.
  const entrando = useRef(false);
  // La vista de ahora, para las respuestas que llegan tarde: si ella tocó «Crea tu cuenta» (o «Entra») mientras Entrar
  // entraba o mandaba el código, esa respuesta ya no cambia la vista (revisión de la T8).
  const vista = useRef(view.kind);
  useEffect(() => {
    vista.current = view.kind;
  }, [view.kind]);
  const sigueEn = (kind: View['kind']) => vista.current === kind;

  // Con la página completa, no con el enrutador: así lo que sigue se pinta ya con (o sin) su sesión.
  const go = (to: string) => window.location.assign(to);
  // Volver a Entrar sin perder la clase a la que iba.
  const entrar = next === '/' ? '/entrar' : `/entrar?volver=${encodeURIComponent(next)}`;

  /** Después de entrar o de terminar un paso: el paso que sigue o, si ya no hay, a donde iba. */
  async function advance() {
    const state = await entryStateAction().catch(() => null);
    if (!state) return go(entrar);
    if (!state.step) return go(next);
    setAccount({ email: state.email, name: state.name, lastName: state.lastName, terminosAceptados: state.terminosAceptados });
    setView({ kind: 'paso', step: state.step });
  }

  /**
   * Entró con el código. Si venía de «Crea tu cuenta», primero guarda su contraseña, todavía en «Entrando…» (el paso del
   * código espera esta promesa) y **antes** de `advance()`: `entryStateAction` descarta el pase durante el alta, y sin
   * pase ya no se guarda. Bien: sigue al alta, sin aviso (Decidido en el plan 7). Corta o muy conocida: la hoja de la
   * contraseña con ese error bajo el primero, sin reintento (Decidido en el plan 6). Sin internet o el servidor: un
   * reintento; si vuelve a fallar, la hoja con «No pudimos guardarla…» (o el de sin internet) bajo el botón (Decidido 5).
   */
  async function trasElCodigo() {
    const password = pendiente.current;
    if (!password) return advance();
    const intento = () => guardarContrasenaAction({ password }).catch(() => null);
    let r = await intento();
    if (!r || (!r.ok && r.field !== 'password')) r = await intento();
    if (r?.ok) {
      pendiente.current = null;
      return advance();
    }
    const inicial = r && r.field === 'password' ? { password, error: r.message, campo: 'p1' as const } : { password, error: r ? NO_SE_GUARDO : ALUMNA_NETWORK_ERROR };
    entrando.current = false;
    setView({ kind: 'contrasena', modo: 'crear', despues: 'alta', inicial });
  }

  /** La hoja de la contraseña tras el código: guardó o la cerró con la ✕. La contraseña se olvida y sigue al alta. */
  function trasLaContrasena() {
    pendiente.current = null;
    return advance();
  }

  /** A Entrar con el correo puesto: la contraseña de «Crea tu cuenta» se olvida. */
  function aEntrar(value: string) {
    pendiente.current = null;
    setEmail(value);
    setView({ kind: 'correo' });
  }

  async function leave() {
    await alumnaAuthClient.signOut().catch(() => undefined);
    go(entrar);
  }

  // Los pasos de la primera vez no se cierran: esto solo corre en Entrar, «Crea tu cuenta», el código y la hoja de la
  // contraseña. Del código regresa a donde se pidió en la misma hoja, que sigue abierta (`false`); la hoja de la
  // contraseña sigue al alta.
  function close() {
    if (view.kind === 'codigo') {
      if (entrando.current) return false;
      // Del código que mandó «Crea tu cuenta», al paso 2 con lo que había escrito.
      if (view.desde === 'crear' && pendiente.current) setView({ kind: 'crear', email, inicial: { paso: 2, password: pendiente.current } });
      else setView({ kind: 'correo' });
      return false;
    }
    if (view.kind === 'contrasena') {
      void trasLaContrasena();
      return false;
    }
    go('/');
  }

  const screen = view.kind === 'paso' ? STEP_SCREENS[view.step.key] : null;
  const enEntrar = view.kind === 'correo' && !(inApp && !stayHere);
  // Entrar y «Crea tu cuenta» (sus dos pasos): la misma hoja, sobre el teclado y con 12 px entre piezas.
  const comoEntrar = enEntrar || view.kind === 'crear';
  if (view.kind === 'paso' && !screen) throw new Error(`Falta la pantalla del paso «${view.step.key}» en STEP_SCREENS`);

  return (
    <>
      <SinEntrarProvider value={view.kind === 'paso'}>{backdrop}</SinEntrarProvider>
      {/* Entrar sube sobre el teclado del celular y lleva 12 px entre piezas (`.gj-ent .hoja{gap:12px}`, con `--a-hueco`: la
          cabeza fija del celular tapa esos 12); «Ábrela en tu navegador» y los demás pasos, como siempre. */}
      <ASheet open onClose={view.kind === 'paso' ? undefined : close} size={screen?.size ?? 'sm'} teclado={comoEntrar} className={comoEntrar ? '[--a-hueco:12px]' : undefined}>
        {view.kind === 'correo' && inApp && !stayHere ? <InAppStep inApp={inApp} onStay={() => setStayHere(true)} /> : null}
        {enEntrar ? (
          <EmailStep
            google={google}
            inApp={inApp}
            email={email}
            onEmail={setEmail}
            onEntered={() => (sigueEn('correo') ? advance() : undefined)}
            onCrear={(value) => setView({ kind: 'crear', email: value })}
            onSent={(value) => {
              if (!sigueEn('correo')) return;
              setEmail(value);
              setGoogleError(null);
              setView({ kind: 'codigo' });
            }}
            next={next}
            googleError={googleError}
            whatsapp={whatsapp}
          />
        ) : null}
        {view.kind === 'crear' ? (
          <CrearCuentaStep
            key={view.inicial ? 2 : 1}
            google={google}
            inApp={inApp}
            next={next}
            whatsapp={whatsapp}
            email={view.email}
            inicial={view.inicial}
            enfocado={view.enfocado}
            onEntrar={aEntrar}
            onSent={(value, password) => {
              if (!sigueEn('crear')) return;
              pendiente.current = password;
              setEmail(value);
              setGoogleError(null);
              setView({ kind: 'codigo', desde: 'crear' });
            }}
            onCambiar={() => {
              pendiente.current = null;
            }}
          />
        ) : null}
        {view.kind === 'codigo' ? (
          <CodeStep
            email={email}
            // Del código de «Crea tu cuenta», «Cambiar correo» regresa a su paso 1 con el correo puesto (como «Cambiar»).
            onChangeEmail={() => {
              if (view.desde === 'crear') {
                pendiente.current = null;
                setView({ kind: 'crear', email, enfocado: true });
              } else setView({ kind: 'correo' });
            }}
            onEntered={trasElCodigo}
            onEntrando={(value) => {
              entrando.current = value;
            }}
          />
        ) : null}
        {/* `contrasena`: la pinta la T10 del acceso (HojaContrasena, rótulo «Ya entraste»), con `trasLaContrasena` al guardar
            o al cerrar. */}
        {view.kind === 'paso' && screen ? <screen.Screen key={view.step.key} step={view.step} account={account} next={next} consentText={consentText} termsVersion={termsVersion} onDone={advance} onLeave={leave} /> : null}
      </ASheet>
    </>
  );
}
