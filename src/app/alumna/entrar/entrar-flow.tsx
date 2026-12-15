'use client';

import { useState, type ComponentType, type ReactNode } from 'react';
import { SinEntrarProvider } from '@/components/alumna/sin-entrar';
import { ASheet, type ASheetSize } from '@/components/alumna/sheet';
import { alumnaAuthClient } from '@/lib/alumna-auth-client';
import type { GoogleError } from '@/lib/alumna/auth-messages';
import type { FirstTimeStep } from '@/lib/alumna/first-time';
import type { InApp } from '@/lib/alumna/in-app';
import { entryStateAction } from '../_acciones/entrada';
import { CodeStep } from './code-step';
import { ConoceteStep } from './conocete-step';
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

/** `crear`: «Crea tu cuenta», con el correo que llevaba escrito en Entrar (la pinta la T9 del acceso). */
type View = { kind: 'correo' } | { kind: 'crear'; email: string } | { kind: 'codigo' } | { kind: 'paso'; step: FirstTimeStep };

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

  async function leave() {
    await alumnaAuthClient.signOut().catch(() => undefined);
    go(entrar);
  }

  // Los pasos de la primera vez no se cierran: esto solo corre en Entrar y en el código. Del código regresa al correo en
  // la misma hoja, que sigue abierta (`false`).
  function close() {
    if (view.kind === 'codigo') {
      setView({ kind: 'correo' });
      return false;
    }
    go('/');
  }

  const screen = view.kind === 'paso' ? STEP_SCREENS[view.step.key] : null;
  const enEntrar = view.kind === 'correo' && !(inApp && !stayHere);
  if (view.kind === 'paso' && !screen) throw new Error(`Falta la pantalla del paso «${view.step.key}» en STEP_SCREENS`);

  return (
    <>
      <SinEntrarProvider value={view.kind === 'paso'}>{backdrop}</SinEntrarProvider>
      {/* Entrar sube sobre el teclado del celular y lleva 12 px entre piezas (`.gj-ent .hoja{gap:12px}`); «Ábrela en tu
          navegador» y los demás pasos, como siempre. La cabeza fija del celular tapa el aire de abajo (16, el de siempre):
          con 12 tapaba 4 px del rótulo «Tu correo», así que aquí tapa 12. */}
      <ASheet open onClose={view.kind === 'paso' ? undefined : close} size={screen?.size ?? 'sm'} teclado={enEntrar} className={enEntrar ? 'gap-3 max-[600px]:[&>[data-cabeza]]:-mb-3 max-[600px]:[&>[data-cabeza]]:pb-3' : undefined}>
        {view.kind === 'correo' && inApp && !stayHere ? <InAppStep inApp={inApp} onStay={() => setStayHere(true)} /> : null}
        {enEntrar ? (
          <EmailStep
            google={google}
            inApp={inApp}
            email={email}
            onEmail={setEmail}
            onEntered={advance}
            onCrear={(value) => setView({ kind: 'crear', email: value })}
            onSent={(value) => {
              setEmail(value);
              setGoogleError(null);
              setView({ kind: 'codigo' });
            }}
            next={next}
            googleError={googleError}
            whatsapp={whatsapp}
          />
        ) : null}
        {view.kind === 'codigo' ? <CodeStep email={email} onChangeEmail={() => setView({ kind: 'correo' })} onEntered={advance} /> : null}
        {view.kind === 'paso' && screen ? <screen.Screen key={view.step.key} step={view.step} account={account} next={next} consentText={consentText} termsVersion={termsVersion} onDone={advance} onLeave={leave} /> : null}
      </ASheet>
    </>
  );
}
