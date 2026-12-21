'use client';

import { Smartphone, User } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { AButton } from '@/components/alumna/button';
import { ASinInternet } from '@/components/alumna/button-error';
import { AConsent } from '@/components/alumna/consent';
import { CampoFecha, type ErroresFecha } from '@/components/alumna/campo-fecha';
import { AField } from '@/components/alumna/field';
import { ANotice } from '@/components/alumna/notice';
import { APhoneField } from '@/components/alumna/phone-field';
import { OTRA_PESTANA } from '@/components/alumna/se-abre';
import { RUEDA_TECLADO } from '@/components/alumna/rueda-teclado';
import { ASheetHeader, PIE_FIJO } from '@/components/alumna/sheet';
import { AStepHeader } from '@/components/alumna/step-header';
import { aInlineLink } from '@/components/alumna/text-link';
import { useCampoALaVista } from '@/components/alumna/use-campo-a-la-vista';
import { ALUMNA_NETWORK_ERROR } from '@/lib/alumna/auth-messages';
import { FECHA_VACIA, fechaIso, type PartesFecha } from '@/lib/alumna/fecha-nacimiento';
import { PRIVACY_URL, TERMS_URL } from '@/lib/alumna/legal';
import { primeroQueFalta, revisarTusDatos, todoVacio, type ErroresTusDatos } from '@/lib/alumna/tus-datos';
import { studioDate } from '@/lib/booking/time';
import { splitPhone, type CountryCode } from '@/lib/phone';
import { cn } from '@/lib/utils';
import { saveProfileAction } from '../_acciones/perfil';
import type { StepScreenProps } from './entrar-flow';

/**
 * Tus datos (renglón 4 de computadora, `datosPaso` con lada «bandera» e íconos en la etiqueta): nombre y apellido
 * lado a lado, celular con su país y la fecha de nacimiento en tres campos, con el mes que se escribe o se escoge
 * (`CampoFecha`, primera crítica, PC1). Arriba de «Continuar», la casilla con que acepta Términos y Privacidad (D-62):
 * nunca viene marcada y sin ella no se crea la cuenta. El servidor la exige y guarda cuándo y la versión que se enseñó al
 * cargar Entrar (`versionVista`, caso 6 de Fable de la 2b). Quien ya los aceptó no la ve.
 * Al tocar «Continuar» se revisa todo a la vez y cada aviso va bajo lo suyo (primera crítica, PC4; `l-err`); solo si pasa se
 * manda. El servidor revisa lo mismo, con los mismos textos (`tus-datos.ts`).
 * No se puede cerrar: quien entró con un correo que no era sale con «Usar otro correo» (no está dibujado;
 * PENDIENTES-FABLE.md).
 * Con el teclado arriba (`l-tec-dat`, primera crítica, C2; lo pone la hoja de Entrar con `teclado`): se van el paso, el correo
 * y «Usar otro correo»; el título y «Continuar» se quedan; los campos y la casilla ruedan en medio.
 */
export function ProfileStep({ step, account, termsVersion, onDone, onLeave }: StepScreenProps) {
  const [name, setName] = useState(account.name);
  const [lastName, setLastName] = useState(account.lastName);
  // El que ya tiene su cuenta, con su país (como en Mis datos); sin él, vacío y con México.
  const [phone, setPhone] = useState(account.phone ?? '');
  const [prefer, setPrefer] = useState<CountryCode>(() => splitPhone(account.phone ?? '').country);
  const [fecha, setFecha] = useState<PartesFecha>(FECHA_VACIA);
  // Hoy en Cancún: el año no pasa de aquí. Solo lo usan los campos al teclear (no se pinta).
  const [hoy] = useState(() => studioDate(new Date()));
  const [terms, setTerms] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ field?: string; message: string; offline?: boolean } | null>(null);
  // Lo que marcó «Continuar», cada cosa en lo suyo (`l-err`).
  const [faltan, setFaltan] = useState<ErroresTusDatos>({});
  // «Todo vacío» (`gl-err-todo`) se decide al tocar «Continuar» y no al escribir: al corregir lo primero, los espacios siguen
  // apretados (y a 360 la liga del correo sigue fuera) hasta el siguiente «Continuar», sin brinco bajo el dedo.
  const [todos, setTodos] = useState(false);
  const errorOf = (field: string) => (error?.field === field ? error.message : undefined);

  // Cada aviso se va al cambiar lo suyo, como en Conócete (`h-con-*`); el del servidor también.
  const quita = (k: keyof ErroresTusDatos) => {
    setFaltan((f) => (f[k] ? { ...f, [k]: undefined } : f));
    if (error?.field === (k === 'fecha' ? 'birthDate' : k)) setError(null);
  };

  async function save(e: FormEvent) {
    e.preventDefault();
    // Todo a la vez, cada aviso en lo suyo (`l-err`); el foco, a lo primero que falta. Nada se manda hasta que pase.
    const todo = revisarTusDatos({ name, lastName, phone, fecha, terminos: terms, pideTerminos: !account.terminosAceptados }, hoy);
    setFaltan(todo);
    setTodos(todoVacio(todo, !account.terminosAceptados));
    // Lo que contestó el servidor la vez pasada (o «Sin internet») ya no vale: se revisa de nuevo.
    setError(null);
    const primero = primeroQueFalta(todo);
    if (primero) return document.getElementById(primero)?.focus();
    const birthDate = fechaIso(fecha);
    setBusy(true);
    const result = await saveProfileAction({ name, lastName, phone, birthDate, aceptaTerminos: terms, versionVista: termsVersion }).catch(() => ({ ok: false as const, message: ALUMNA_NETWORK_ERROR, field: undefined, offline: true }));
    if (!result.ok) {
      setBusy(false);
      setError({ field: result.field, message: result.message, offline: 'offline' in result });
      // El aviso va junto a la casilla: el foco también, para marcarla de una vez.
      if (result.field === 'aceptaTerminos') document.getElementById('terminos')?.focus();
      return;
    }
    // Sigue «cargando» hasta que se pinte el paso que sigue.
    await onDone();
  }

  // El aviso de cada cosa: el de la pantalla o, si pasó y el servidor contestó otro, el del servidor.
  const avisoDe = (k: 'name' | 'lastName' | 'phone' | 'aceptaTerminos') => faltan[k] ?? errorOf(k);
  // Lo que contestó el servidor marca los tres (no dice cuál parte).
  const errorFecha: ErroresFecha | null = faltan.fecha ?? (error?.field === 'birthDate' ? { partes: ['dia', 'mes', 'anio'], texto: error.message } : null);
  // `.gl-err`: con lo que marcó «Continuar» o el servidor. El aviso de la fecha mientras escribe no cambia el aire (`l-fec`,
  // `revisa()`): los campos siguen a 8 y el formulario no brinca bajo el dedo.
  const hayAvisos = Object.values(faltan).some(Boolean) || !!error?.field;
  useCampoALaVista();

  return (
    <>
      <ASheetHeader
        step={
          // `.gl-err-todo .hoja{gap:12px}` también acorta de la manija al paso (solo celular: en tableta y computadora no hay
          // manija, `.tel.tab .ln .hoja>.asa{display:none}`) y del paso al título; a 360, a 8. Con los 2 del paso
          // (`.pv-hoja .pv-c{margin-top:2px}`, en `AStepHeader`): a 360 empieza a 26 de la orilla, como el dibujo (16 + 8 + 2;
          // ahí la hoja mide 596 y no rueda).
          // A 390 se queda en 28 y no en 30: el aviso de la fecha va a 6 y no a 4 (aprobado, «como la app»), y así la hoja
          // mide lo mismo que el dibujo (671).
          // Con el teclado, el paso se va con su margen (`.gl-kb .hoja .pv-c{display:none}`): el título queda a 12 de la manija.
          <div className={cn('in-data-[teclado]:hidden', todos && '-mb-1 max-[600px]:min-[381px]:-mt-1.5 max-[380px]:-mt-2 max-[380px]:-mb-2')}>
            <AStepHeader n={step.n} of={step.of} name={step.name} />
          </div>
        }
        title="¿Cómo te llamas?"
      />
      <form
        id="datos"
        onSubmit={save}
        noValidate
        data-errores={hayAvisos ? '' : undefined}
        data-errores-todo={todos ? '' : undefined}
        className={cn(
          'flex flex-col gap-4',
          // `.gl-err .campo{gap:6px}`: con avisos, 6 px entre el rótulo, el campo y su aviso; y cada aviso entra bajando (`gl-baja`).
          'data-errores:[&_[data-campo]]:gap-1.5 data-errores:[&_[id$=-error]]:motion-safe:animate-[a-baja_.22s_ease-out_both]',
          // `.gl-err-todo .hoja{gap:12px}`: 12 entre piezas; los 16 de la hoja sobre el formulario se acortan a 12 (y a 8 a 360,
          // con 4 dentro de cada campo y 16 abajo en vez de 24: `.tel.a360 .ln.gl-err-todo`).
          'data-errores-todo:-mt-1 data-errores-todo:gap-3',
          'max-[380px]:data-errores-todo:-mt-2 max-[380px]:data-errores-todo:gap-2 max-[380px]:data-errores-todo:[&_[data-campo]]:gap-1',
          // Con el teclado (`l-tec-dat`), el formulario es lo que rueda (`.gl-rueda`): los campos y la casilla; «Continuar» va
          // pegado abajo dentro de él (`data-rueda-fijo`), con lo que el pie se queda igual sin teclado. Sin el relleno de abajo:
          // los 8 de `.gl-rueda` van sobre el botón. Lo del teclado gana a lo de todo vacío (es otra hoja: `.gl-kb .hoja`).
          // Lo que el navegador lleva a la vista (el campo al enfocarlo, la lista de meses) no queda detrás del botón: todo lo de
          // fuera del bloque pegado lleva de margen abajo su alto (`--a-fijo`, lo pone `useCampoALaVista`), y lo de dentro, nada
          // (enfocar «Continuar» no rueda). La lista de meses queda al ras de donde se corta lo que rueda, a 12 del botón (8 a
          // 360), como `ensena()` con el teclado (sin `.pie` dentro de `.gl-rueda`, su tope es la orilla de abajo); gana a su
          // `scroll-mb-2` de sin teclado. Baja 4 sobre el relleno de la hoja: son los 4 de abajo del botón, para su aro de foco,
          // y el botón sigue a 12 de la orilla.
          RUEDA_TECLADO,
          'group-data-[teclado]/hoja:pb-0 max-[380px]:group-data-[teclado]/hoja:pb-0',
          'group-data-[teclado]/hoja:-mb-1 group-data-[teclado]/hoja:[&_:not([data-rueda-fijo]_*)]:scroll-mb-(--a-fijo)',
          'group-data-[teclado]/hoja:data-errores-todo:gap-3.5 max-[380px]:group-data-[teclado]/hoja:data-errores-todo:-mt-1 max-[380px]:group-data-[teclado]/hoja:data-errores-todo:gap-2',
        )}
      >
        {/* `.gl-dat .dos{align-items:start}`: nombre y apellido alineados arriba aunque solo uno tenga aviso. */}
        <div className="grid grid-cols-2 items-start gap-3">
          <AField
            id="nombre"
            label="Nombre"
            icon={User}
            placeholder="Nombre"
            autoComplete="given-name"
            autoCapitalize="words"
            maxLength={60}
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              quita('name');
            }}
            error={avisoDe('name')}
          />
          <AField
            id="apellido"
            label="Apellido"
            placeholder="Apellido"
            autoComplete="family-name"
            autoCapitalize="words"
            maxLength={60}
            value={lastName}
            onChange={(e) => {
              setLastName(e.target.value);
              quita('lastName');
            }}
            error={avisoDe('lastName')}
          />
        </div>
        <APhoneField
          id="celular"
          label="Celular"
          icon={Smartphone}
          value={phone}
          onChange={(v) => {
            setPhone(v);
            if (v !== phone) quita('phone');
          }}
          country={prefer}
          onCountryChange={setPrefer}
          error={avisoDe('phone')}
        />
        <CampoFecha
          id="nacimiento"
          icono
          hoy={hoy}
          value={fecha}
          onChange={(cambia) => {
            setFecha(cambia);
            // Lo que no entra (la tecla que se sacude) no cambia nada: el aviso se queda.
            const nueva = cambia(fecha);
            if (nueva.dia !== fecha.dia || nueva.mes !== fecha.mes || nueva.mesTexto !== fecha.mesTexto || nueva.anio !== fecha.anio) quita('fecha');
          }}
          errores={errorFecha}
        />
        {error && !error.field && !error.offline ? <ANotice tone="error">{error.message}</ANotice> : null}
        {/* El pie (`.hoja>.pie{position:sticky}`, §3): la casilla, «Continuar» y el correo, siempre a la vista en celular; lo que
            rueda pasa por debajo. En celular, 12 de aire propio sobre el espacio entre piezas, como el `padding-top` del pie del
            dibujo; a 360 con todo vacío, 16 abajo en vez de 24 (`.tel.a360 .ln.gl-err-todo .hoja{padding-bottom:16px}`). */}
        <div
          className={cn(
            'mt-3 flex flex-col gap-2',
            PIE_FIJO,
            'max-[600px]:mt-0 max-[600px]:pt-3',
            todos && 'max-[380px]:pb-[calc(env(safe-area-inset-bottom)+16px)]!',
            // Con el teclado no cuenta: la casilla rueda con los campos, el botón se pega abajo y el correo se va.
            'group-data-[teclado]/hoja:contents group-data-[teclado]/hoja:[&>*]:shrink-0',
          )}
        >
          {account.terminosAceptados ? null : (
            <AConsent
              id="terminos"
              short
              required
              // Con el teclado, el margen de abajo de su aviso no cuenta dentro de lo que rueda (`l-tec-err`,
              // `.gl-kb .gl-rueda>.ga-ter{margin-bottom:0}`): del aviso a «Continuar» quedan los 20 de la casilla sin aviso (12 a 360).
              className="group-data-[teclado]/hoja:mb-0"
              label="Acepto los Términos y el Aviso de privacidad."
              checked={terms}
              onChange={(v) => {
                setTerms(v);
                quita('aceptaTerminos');
              }}
              error={avisoDe('aceptaTerminos')}
            >
              Acepto los{' '}
              <a href={TERMS_URL} target="_blank" rel="noreferrer" className={aInlineLink}>
                Términos
                {OTRA_PESTANA}
              </a>{' '}
              y el{' '}
              {/* «Aviso de privacidad.» no se parte, en ningún ancho (`.ln .gl-nw{white-space:nowrap}`, `terL` de mas-3e-l.js). */}
              <span className="whitespace-nowrap">
                <a href={PRIVACY_URL} target="_blank" rel="noreferrer" className={aInlineLink}>
                  Aviso de privacidad
                  {OTRA_PESTANA}
                </a>
                .
              </span>
            </AConsent>
          )}
          {/* Sin teclado no cuenta (`contents`). Con él, «Continuar» se queda pegado abajo de lo que rueda, a 20 de la casilla (los 8
              de abajo de `.gl-rueda` y los 12 entre piezas de la hoja; 4 y 8 a 360), y lo que rueda se esconde a 12 de él (8 a 360).
              Con 4 abajo para que el aro del foco (2 y 2 de separación) no se corte. */}
          <div
            data-rueda-fijo=""
            className={cn(
              'contents',
              'group-data-[teclado]/hoja:sticky group-data-[teclado]/hoja:bottom-0 group-data-[teclado]/hoja:z-10 group-data-[teclado]/hoja:-mx-1 group-data-[teclado]/hoja:-mt-1.5 group-data-[teclado]/hoja:flex group-data-[teclado]/hoja:flex-col group-data-[teclado]/hoja:gap-2 group-data-[teclado]/hoja:bg-background group-data-[teclado]/hoja:px-1 group-data-[teclado]/hoja:pt-3 group-data-[teclado]/hoja:pb-1',
              'max-[380px]:group-data-[teclado]/hoja:-mt-1 max-[380px]:group-data-[teclado]/hoja:pt-2',
            )}
          >
            <AButton type="submit" block loading={busy} failed={error?.offline} aria-describedby={error?.offline ? 'continuar-falla' : undefined}>
              Continuar
            </AButton>
            {error?.offline ? <ASinInternet id="continuar-falla" /> : null}
          </div>
          {/* El correo con que entró, dentro del pie como `.otro` del dibujo (`align-self:center`), a 8 px de «Continuar» (a-nom).
              A 360 con todo vacío se va (`.tel.a360 .ln.gl-err-todo .otro{display:none}`): ningún aviso queda bajo el botón. */}
          <p className={cn('flex max-w-full flex-wrap items-baseline justify-center gap-x-2.5 self-center text-center text-sm leading-normal text-(--a-txt2) in-data-[teclado]:hidden', todos && 'max-[380px]:hidden')}>
            <span className="max-w-full break-all">{account.email}</span>
            <button type="button" onClick={onLeave} disabled={busy} className={`${aInlineLink} whitespace-nowrap`}>
              Usar otro correo
            </button>
          </p>
        </div>
      </form>
    </>
  );
}
