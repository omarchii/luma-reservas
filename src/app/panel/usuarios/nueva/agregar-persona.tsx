'use client';

import { CircleAlert, IdCard, Mail, Send, User, UserPlus } from 'lucide-react';
import { MotionConfig, motion, useReducedMotion } from 'motion/react';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type CSSProperties, type FormEvent, type ReactNode } from 'react';
import { toast } from 'sonner';
import { FieldMessage } from '@/components/kit/field-message';
import { PreguntaAlSalir, enfocarElError } from '@/components/kit/guardar';
import { Eyebrow, TITULO_PAGINA } from '@/components/kit/page-head';
import { SELECT_CLASS } from '@/components/kit/select-class';
import { avisarListo } from '@/components/panel/listo';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { describedBy } from '@/lib/aria-campo';
import { CURVA_UI } from '@/lib/curva';
import { intentar } from '@/lib/panel/ajustes-comun';
import { personaHref } from '@/lib/puestos/direccion';
import { pistaDeFicha } from '@/lib/puestos/nombres';
import { cn } from '@/lib/utils';
import { createMemberAction } from '../actions';
import { ResumenAlEmpezar } from './resumen-al-empezar';
import { TarjetasDePuesto } from './tarjetas-puesto';
import { CORREO, FALTA_AL_CORREO, FALTA_NOMBRE, SIN_FICHAS_LIBRES, avisoDeInvitacion, conTarjetasChicas, textoDeFalloInvitar, type PuestoParaInvitar } from './textos';

const lugar = (i: number) => ({ '--i': i }) as CSSProperties;

/** Falta hacer algo: no se va solo, se cierra con su ✕ (de 44, a la derecha y sin fondo; la de sonner mide 20 y va en la esquina). */
const AVISO_QUE_SE_QUEDA = {
  duration: Infinity,
  closeButton: true,
  classNames: {
    toast: '!pr-14',
    closeButton: '!top-1/2 !right-1.5 !left-auto !size-11 ![transform:translateY(-50%)] !border-0 !bg-transparent !text-ink hover:!text-em focus-visible:!shadow-[0_0_0_2px_var(--em)] [&>svg]:!size-5',
  },
};

/** Un campo con su ícono adentro (`.b5x-in`, p5-v2.css:187-190): a 16 de la orilla, de 20, en letra secundaria; con el foco, carbón. */
function ConIcono({ icono, className, children }: { icono: ReactNode; className?: string; children: ReactNode }) {
  return (
    <span
      className={cn(
        'relative block focus-within:[&>svg]:text-ink [&>svg]:pointer-events-none [&>svg]:absolute [&>svg]:top-1/2 [&>svg]:left-4 [&>svg]:size-5 [&>svg]:-translate-y-1/2 [&>svg]:stroke-[1.8] [&>svg]:text-muted-ink [&>svg]:transition-colors [&>svg]:duration-200 motion-reduce:[&>svg]:transition-none',
        className,
      )}
    >
      {children}
      {icono}
    </span>
  );
}

/**
 * Agregar persona (spec del panel, parte 1, sección 9; bloque 5, `invitarH`, p5-v2.js:316-332; bloque 7, `invitar7`):
 * nombre, correo, el puesto en tarjetas, «Al empezar va a poder» y su ficha. No manda permisos: el servidor le da los del
 * puesto en la misma transacción (duda 7). Al mandar, a su cuenta: `router.replace`, para que Atrás no regrese a un
 * formulario ya mandado.
 */
export function AgregarPersona({
  puestos,
  fichas,
  inicial,
  textos,
}: {
  puestos: PuestoParaInvitar[];
  fichas: { id: string; name: string }[];
  inicial: { puesto: string | null; teamMemberId: string; nombre: string };
  textos: { yaNoExisteElige: string };
}) {
  const router = useRouter();
  const quieto = useReducedMotion();
  const [nombre, setNombre] = useState(inicial.nombre);
  const [correo, setCorreo] = useState('');
  const [clave, setClave] = useState<string | null>(inicial.puesto);
  const [fichaElegida, setFicha] = useState(inicial.teamMemberId);
  const [errores, setErrores] = useState<{ nombre?: string; correo?: string; ficha?: string }>({});
  const [arriba, setArriba] = useState<string | null>(null);
  const [mandando, setMandando] = useState(false);
  const [hecho, setHecho] = useState(false);
  const [tocado, setTocado] = useState(false);
  const enVuelo = useRef(false);
  // Si se salió mientras mandaba, la respuesta llega a otra pantalla: el aviso sale, pero no la lleva a la cuenta nueva ni
  // le quita el foco. Cuenta desde «Salir sin guardar»: la página sigue montada hasta que carga la otra.
  const sigueAqui = useRef(false);
  useEffect(() => {
    sigueAqui.current = true;
    return () => {
      sigueAqui.current = false;
    };
  }, []);

  const puesto = puestos.find((p) => p.clave === clave) ?? null;
  // Si otra persona ya ligó esa ficha, al releer sale de la lista: la que se manda es la que se ve elegida.
  const ficha = fichas.some((f) => f.id === fichaElegida) ? fichaElegida : '';
  // El error que no es de un campo toma el lugar de «Le llega un correo…» (D-54). También si el panel se releyó y el
  // puesto elegido ya no está: dice por qué ninguna tarjeta va marcada.
  const aviso = arriba ?? (clave !== null && puesto === null ? textos.yaNoExisteElige : null);
  // Lo que llegó escrito con `?ficha=` no cuenta como cambio.
  const sucio = !hecho && (nombre.trim() !== inicial.nombre || correo.trim() !== '');

  function elegir(c: string) {
    if (enVuelo.current) return; // ya no iría en lo que se mandó
    setClave(c);
    setTocado(true);
    if (arriba === textos.yaNoExisteElige) setArriba(null);
  }

  async function alMandar(e: FormEvent) {
    e.preventDefault();
    if (enVuelo.current || !puesto) return;
    const eNombre = nombre.trim() ? undefined : FALTA_NOMBRE;
    const eCorreo = CORREO.test(correo.trim()) ? undefined : FALTA_AL_CORREO;
    if (eNombre || eCorreo) {
      setErrores({ nombre: eNombre, correo: eCorreo });
      enfocarElError();
      return;
    }
    enVuelo.current = true;
    setMandando(true);
    setErrores({});
    setArriba(null);
    const r = await intentar(() => createMemberAction({ name: nombre, email: correo, role: puesto.clave, teamMemberId: ficha || null }));
    if (r?.ok) {
      setHecho(true); // ya no pregunta al salir
      const texto = avisoDeInvitacion({ nombre, correo, salio: r.data.inviteSent });
      if (r.data.inviteSent) avisarListo(texto);
      else toast.warning(texto, AVISO_QUE_SE_QUEDA);
      if (sigueAqui.current) router.replace(personaHref(r.data.id));
      return; // `mandando` se queda mientras cambia de pantalla: no se manda dos veces
    }
    enVuelo.current = false;
    setMandando(false);
    if (!sigueAqui.current) return;
    if (r?.field === 'email') setErrores({ correo: r.message });
    else if (r?.field === 'name') setErrores({ nombre: r.message });
    else if (r?.field === 'teamMemberId') {
      setErrores({ ficha: r.message });
      router.refresh(); // esa ficha ya no se puede elegir
    } else {
      setArriba(textoDeFalloInvitar(r));
      if (r?.message === textos.yaNoExisteElige) {
        // Otra persona lo quitó mientras tanto: se vuelven a leer las tarjetas y ninguna queda elegida (duda nueva).
        setClave(null);
        router.refresh();
      }
    }
    enfocarElError();
  }

  return (
    <MotionConfig reducedMotion="user">
      {/* `.b5x-inv` (p5-v2.css:178): hasta 960. No va al centro: las migas las pone el armazón, a la izquierda, y el título va
          debajo de ellas, como en el dibujo. `inv` mide si «Al empezar va a poder» cabe a la derecha (680, :182-185). */}
      <div className="@container/inv flex w-full max-w-[60rem] flex-col gap-6">
        <header className="rise flex flex-col gap-3.5" style={lugar(0)}>
          <div>
            <Eyebrow className="lg:hidden">Ajustes</Eyebrow>
            <h1 className={cn(TITULO_PAGINA, 'mt-1 flex items-center gap-3.5 lg:mt-0')}>
              <span aria-hidden className="grid size-12 flex-none place-items-center rounded-full bg-surface shadow-card">
                <UserPlus className="size-6" strokeWidth={1.8} />
              </span>
              Agregar persona
            </h1>
          </div>
          {aviso ? (
            // Con el foco aquí, en celular la página sube hasta el error: el botón queda muy abajo.
            <p key={aviso} role="alert" tabIndex={-1} data-savebar-focus="" className="mece flex max-w-[37.5rem] items-start gap-2 text-base leading-[1.45] font-medium text-em outline-none">
              <CircleAlert className="mt-px size-5 shrink-0" strokeWidth={1.8} aria-hidden />
              <span>{aviso}</span>
            </p>
          ) : (
            <p className="max-w-[37.5rem] text-base leading-[1.45] text-muted-ink">Le llega un correo con un enlace para elegir su contraseña. Tú no necesitas saberla.</p>
          )}
        </header>

        <form onSubmit={alMandar} noValidate className="grid grid-cols-[minmax(0,1fr)] items-start gap-5 @min-[42.5rem]/inv:grid-cols-[minmax(0,1fr)_19.5rem]">
          <section className="rise @container/forma flex min-w-0 flex-col gap-[1.125rem] rounded-card bg-surface px-5 py-[1.375rem] shadow-card lg:p-6" style={lugar(1)}>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="nombre">Nombre</Label>
              <ConIcono icono={<User aria-hidden />}>
                <Input
                  id="nombre"
                  value={nombre}
                  readOnly={mandando}
                  maxLength={60}
                  autoComplete="off"
                  placeholder="Ej. Daniela"
                  className="pl-[2.875rem]"
                  onChange={(e) => {
                    setNombre(e.target.value);
                    if (errores.nombre) setErrores((x) => ({ ...x, nombre: undefined }));
                  }}
                  aria-invalid={errores.nombre ? true : undefined}
                  aria-describedby={describedBy(errores.nombre && 'nombre-error')}
                />
              </ConIcono>
              <FieldMessage id="nombre-error">{errores.nombre}</FieldMessage>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="correo">Correo</Label>
              <ConIcono icono={<Mail aria-hidden />}>
                <Input
                  id="correo"
                  type="email"
                  inputMode="email"
                  autoCapitalize="none"
                  spellCheck={false}
                  value={correo}
                  readOnly={mandando}
                  autoComplete="off"
                  placeholder="nombre@correo.com"
                  className="pl-[2.875rem]"
                  onChange={(e) => {
                    setCorreo(e.target.value);
                    if (errores.correo) setErrores((x) => ({ ...x, correo: undefined }));
                  }}
                  aria-invalid={errores.correo ? true : undefined}
                  aria-describedby={describedBy(errores.correo && 'correo-error')}
                />
              </ConIcono>
              <FieldMessage id="correo-error">{errores.correo}</FieldMessage>
            </div>
            <fieldset className="min-w-0">
              <legend className="mb-2 text-[0.8125rem] leading-snug font-medium">¿Qué va a hacer en el panel?</legend>
              <TarjetasDePuesto puestos={puestos} elegido={clave} chicas={conTarjetasChicas(puestos.length)} animar={tocado} alElegir={elegir} />
            </fieldset>
            <ResumenAlEmpezar puesto={puesto} className="@min-[42.5rem]/inv:hidden" />
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="ficha">¿Cuál es su ficha en el equipo?</Label>
              {errores.ficha ? null : (
                <p id="ficha-apoyo" className="text-[0.875rem] leading-[1.45] text-muted-ink">
                  {fichas.length > 0 ? pistaDeFicha(puesto?.permisos.includes('perfil.proponer') ?? false) : SIN_FICHAS_LIBRES}
                </p>
              )}
              {/* «Más grande» en celular: el ícono se quita antes que cortar «Todavía no tiene ficha». */}
              <ConIcono icono={<IdCard aria-hidden />} className="@max-[15.5rem]/forma:[&>svg]:hidden">
                <select
                  id="ficha"
                  value={ficha}
                  onChange={(e) => {
                    if (enVuelo.current) return; // ya no iría en lo que se mandó
                    setFicha(e.target.value);
                    if (errores.ficha) setErrores((x) => ({ ...x, ficha: undefined }));
                  }}
                  aria-describedby={describedBy(errores.ficha ? 'ficha-error' : 'ficha-apoyo')}
                  aria-invalid={errores.ficha ? true : undefined}
                  className={cn(SELECT_CLASS, 'pl-[2.875rem] @max-[15.5rem]/forma:pl-4')}
                >
                  <option value="">Todavía no tiene ficha</option>
                  {fichas.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
                </select>
              </ConIcono>
              <FieldMessage id="ficha-error">{errores.ficha}</FieldMessage>
            </div>
          </section>
          {/* Entra como las demás (`.rise`, en tercer lugar), pero con Motion: aparece según el ancho de la página y la animación
              del CSS volvería a empezar cada vez que se vuelve a medir (en la foto de la página entera salía en blanco). */}
          <div className="hidden @min-[42.5rem]/inv:sticky @min-[42.5rem]/inv:top-6 @min-[42.5rem]/inv:col-start-2 @min-[42.5rem]/inv:row-span-2 @min-[42.5rem]/inv:row-start-1 @min-[42.5rem]/inv:block">
            <motion.div initial={quieto ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25, delay: 0.1, ease: CURVA_UI }}>
              <ResumenAlEmpezar puesto={puesto} lado />
            </motion.div>
          </div>
          <div className="rise flex @min-[42.5rem]/inv:col-start-1" style={lugar(2)}>
            <Button type="submit" data-guardar="" loading={mandando} disabled={!puesto} className="group/env flex-1 @min-[42.5rem]/inv:flex-none">
              {mandando ? null : (
                <Send
                  className="size-5 transition-transform duration-200 ease-ui motion-reduce:transition-none lg:group-hover/env:translate-x-0.5 lg:group-hover/env:-translate-y-0.5 motion-reduce:group-hover/env:translate-none"
                  strokeWidth={1.8}
                  aria-hidden
                />
              )}
              {mandando ? 'Mandando…' : 'Mandar invitación'}
            </Button>
          </div>
        </form>
      </div>
      <PreguntaAlSalir
        cambios={sucio}
        alSalir={() => {
          sigueAqui.current = false;
        }}
      />
    </MotionConfig>
  );
}
