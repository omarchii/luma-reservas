'use client';

import { useEffect, useRef, useState, type ComponentType, type ReactNode } from 'react';
import { dejarAviso } from '@/components/alumna/aviso-al-volver';
import { HojaContrasena, type ResultadoGuardar } from '@/components/alumna/hoja-contrasena';
import { SinEntrarProvider } from '@/components/alumna/sin-entrar';
import { ASheet, type ASheetSize } from '@/components/alumna/sheet';
import type { ActionResult } from '@/lib/action-result';
import { alumnaAuthClient } from '@/lib/alumna-auth-client';
import { ALUMNA_NETWORK_ERROR, type GoogleError } from '@/lib/alumna/auth-messages';
import { AVISO_CONTRASENA, LISTO_CAMBIADA, LISTO_CREADA, NO_SE_GUARDO, PASO_TIEMPO_CAMBIAR, PASO_TIEMPO_CREAR } from '@/lib/alumna/contrasena-textos';
import type { FirstTimeStep } from '@/lib/alumna/first-time';
import type { InApp } from '@/lib/alumna/in-app';
import { guardarTrasElCodigo } from '@/lib/alumna/contrasena-tras-codigo';
import { guardarContrasenaAction, yaTieneContrasenaAction } from '../_acciones/contrasena';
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

/** La respuesta de `guardarContrasenaAction`, como la lee la hoja. Sin respuesta, lanza: la hoja dice sin internet. */
function aResultado(r: ActionResult<{ creada: boolean }> | undefined): ResultadoGuardar {
  if (!r) throw new Error('Sin respuesta al guardar la contraseña');
  return r.ok ? { ok: true, creada: r.data.creada } : { ok: false, message: r.message, field: r.field };
}

/**
 * `crear`: «Crea tu cuenta», con el correo que llevaba escrito en Entrar; `inicial` al regresar del código con la ✕ (el
 * paso 2 con lo que había escrito); `enfocado` al regresar con «Cambiar correo» (el paso 1 con el correo enfocado).
 * `codigo`: `desde: 'crear'` si lo mandó el paso 2 de «Crea tu cuenta» (al regresar, vuelve ahí).
 * `contrasena`: la hoja «Crea tu contraseña» o «Tu contraseña nueva» (rótulo «Ya entraste», `j-cre`). `despues: 'ir'`: entró
 * con el código de Entrar y le toca la hoja (Decidido en el plan 3); al guardar, a donde iba con el aviso «Listo»; con la
 * ✕, a donde iba sin aviso. `despues: 'alta'`: tras el código de «Crea tu cuenta», la contraseña no se guardó (Decidido 5):
 * llega con ella en los dos campos y su error; al guardar o con la ✕, sigue al alta, sin aviso (Decidido en el plan 7).
 * `vencido`: tocó «Guardar contraseña» con el pase vencido (`j-ven`): la hoja se queda quieta con este aviso y la ✕ hace lo
 * de siempre.
 */
type View =
  | { kind: 'correo' }
  | { kind: 'crear'; email: string; inicial?: { paso: 2; password: string }; enfocado?: true }
  | { kind: 'codigo'; desde?: 'crear' }
  | {
      kind: 'contrasena';
      modo: 'crear' | 'cambiar';
      /** 'ir': tras guardar o cerrar, a donde iba. 'alta': la hoja de Decidido 5, sigue el alta. */
      despues: 'ir' | 'alta';
      inicial?: { password: string; error: string; campo?: 'p1' | 'boton' };
      vencido?: string;
    }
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
  // La hoja de la contraseña está guardando: mientras, no se cierra.
  const [guardando, setGuardando] = useState(false);
  // La hoja de la contraseña ya guardó: no se cierra (ni Esc, ni tocar fuera, ni deslizar) mientras sigue a donde va.
  // `onGuardando(false)` llega igual tras guardar (Tu cuenta lo necesita), así que `guardando` no basta.
  const yaGuardo = useRef(false);
  // La vista de ahora, para las respuestas que llegan tarde: si ella tocó «Crea tu cuenta» (o «Entra») mientras Entrar
  // entraba o mandaba el código, esa respuesta ya no cambia la vista (revisión de la T8).
  const vista = useRef(view.kind);
  useEffect(() => {
    vista.current = view.kind;
    // Fuera del código, nada está entrando: si alguna vez vuelve a él, su ✕ responde.
    if (view.kind !== 'codigo') entrando.current = false;
  }, [view.kind]);
  // Otra vista u otra hoja de la contraseña (la del alta y la de Entrar): esa todavía no guardó.
  const hoja = view.kind === 'contrasena' ? view.despues : null;
  useEffect(() => {
    yaGuardo.current = false;
  }, [view.kind, hoja]);
  const sigueEn = (kind: View['kind']) => vista.current === kind;

  // Con la página completa, no con el enrutador: así lo que sigue se pinta ya con (o sin) su sesión.
  const go = (to: string) => window.location.assign(to);
  // Volver a Entrar sin perder la clase a la que iba.
  const entrar = next === '/' ? '/entrar' : `/entrar?volver=${encodeURIComponent(next)}`;

  /**
   * Después de entrar o de terminar un paso: el paso que sigue o, si ya no hay, a donde iba. Entró con el código y no le
   * falta ningún paso: antes, la hoja de la contraseña, si le toca (con el alta pendiente el servidor ya dice que no:
   * Decidido 3). `entryStateAction` la pregunta una sola vez por entrada.
   */
  async function advance() {
    const state = await entryStateAction().catch(() => null);
    if (!state) return go(entrar);
    if (state.contrasena && !state.step) {
      setEmail(state.email);
      return setView({ kind: 'contrasena', modo: state.contrasena, despues: 'ir' });
    }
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
   * Si el reintento dice que el pase ya se gastó y ya tiene contraseña, el primero sí guardó: sigue como bien.
   */
  async function trasElCodigo() {
    const password = pendiente.current;
    if (!password) return advance();
    const r = await guardarTrasElCodigo(
      () => guardarContrasenaAction({ password }).catch(() => null),
      () => yaTieneContrasenaAction().catch(() => false),
    );
    if (r?.ok) {
      pendiente.current = null;
      return advance();
    }
    const inicial = r && !r.ok && r.field === 'password' ? { password, error: r.message, campo: 'p1' as const } : { password, error: r ? NO_SE_GUARDO : ALUMNA_NETWORK_ERROR };
    setView({ kind: 'contrasena', modo: 'crear', despues: 'alta', inicial });
  }

  /** La hoja de la contraseña tras el código de «Crea tu cuenta»: guardó o la cerró con la ✕. La contraseña se olvida y sigue al alta. */
  function trasLaContrasena() {
    pendiente.current = null;
    return advance();
  }

  /** Guardó en la hoja de la contraseña. De Entrar, a donde iba con el aviso «Listo»; del alta, sigue sin aviso. */
  function contrasenaLista(despues: 'ir' | 'alta', creada: boolean) {
    yaGuardo.current = true;
    if (despues === 'alta') return void trasLaContrasena();
    dejarAviso(creada ? LISTO_CREADA : LISTO_CAMBIADA, AVISO_CONTRASENA);
    go(next);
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
  // contraseña. Del código regresa a donde se pidió en la misma hoja, que sigue abierta (`false`). La hoja de la
  // contraseña no se cierra mientras guarda; la del alta sigue al alta y la de Entrar va a donde iba, sin volver a preguntar
  // (con «Tu contraseña nueva» el pase sigue vivo y la hoja saldría otra vez).
  function close() {
    if (view.kind === 'codigo') {
      if (entrando.current) return false;
      // Del código que mandó «Crea tu cuenta», al paso 2 con lo que había escrito.
      if (view.desde === 'crear' && pendiente.current) setView({ kind: 'crear', email, inicial: { paso: 2, password: pendiente.current } });
      else setView({ kind: 'correo' });
      return false;
    }
    if (view.kind === 'contrasena') {
      if (guardando || yaGuardo.current) return false;
      if (view.despues === 'alta') {
        void trasLaContrasena();
        return false;
      }
      return go(next);
    }
    go('/');
  }

  const screen = view.kind === 'paso' ? STEP_SCREENS[view.step.key] : null;
  const enEntrar = view.kind === 'correo' && !(inApp && !stayHere);
  // Entrar, «Crea tu cuenta» (sus dos pasos) y la hoja de la contraseña: sobre el teclado y con 12 px entre piezas.
  const comoEntrar = enEntrar || view.kind === 'crear' || view.kind === 'contrasena';
  if (view.kind === 'paso' && !screen) throw new Error(`Falta la pantalla del paso «${view.step.key}» en STEP_SCREENS`);

  return (
    <>
      <SinEntrarProvider value={view.kind === 'paso'}>{backdrop}</SinEntrarProvider>
      {/* Entrar y la contraseña suben sobre el teclado del celular y llevan 12 px entre piezas (`.gj-ent .hoja,.gj-cre .hoja{gap:12px}`,
          con `--a-hueco`: la cabeza fija del celular tapa esos 12); «Ábrela en tu navegador» y los demás pasos, como siempre. */}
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
        {view.kind === 'contrasena' ? (
          <HojaContrasena
            key={view.despues}
            rotulo="Ya entraste"
            modo={view.modo}
            email={email}
            inicial={view.inicial}
            onGuardar={(password) => guardarContrasenaAction({ password }).then(aResultado)}
            onListo={(creada) => contrasenaLista(view.despues, creada)}
            onGuardando={setGuardando}
            // El pase venció o se perdió (`j-ven`): la hoja no se cierra; se queda con lo escrito (misma hoja: su `key` no
            // cambia), el aviso bajo el botón apagado y la ✕ como salida.
            onPaseVencido={() => setView((v) => (v.kind === 'contrasena' ? { ...v, vencido: v.modo === 'crear' ? PASO_TIEMPO_CREAR : PASO_TIEMPO_CAMBIAR } : v))}
            vencido={view.vencido}
          />
        ) : null}
        {view.kind === 'paso' && screen ? <screen.Screen key={view.step.key} step={view.step} account={account} next={next} consentText={consentText} termsVersion={termsVersion} onDone={advance} onLeave={leave} /> : null}
      </ASheet>
    </>
  );
}
