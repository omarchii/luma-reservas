'use client';

import { CircleCheck, Lock, Mail, Pencil, RefreshCw, TriangleAlert, UserRound } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { createContext, use, useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { toast } from 'sonner';
import { Avatar } from '@/components/kit/avatar';
import { BotonesHoja, CambiaEncabezado, CuerpoHojaD33, HojaD33, Pie } from '@/components/panel/hoja-d33';
import { avisarListo } from '@/components/panel/listo';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type { ActionResult } from '@/lib/action-result';
import { describedBy } from '@/lib/aria-campo';
import { intentar, textoDeFallo } from '@/lib/panel/ajustes-comun';
import { cn } from '@/lib/utils';
import { useVentana } from '@/lib/use-ventana';
import { changeEmailAction, linkTeamMemberAction, setActiveAction, updateMemberAction } from '../actions';
import { quitarAvisoDeInvitacion } from '../aviso-invitacion';
import type { CuentaVista } from './cuenta';

/** `sinSalida`: el paso lleva la ✕ (D-69); sin decirlo, sin ella (trae su «No, …»). */
type Encabezado = { icono: ReactNode; titulo: string; bajoTitulo?: string; sinSalida?: boolean };
type Cuerpo = Omit<Parameters<typeof CuerpoHojaD33>[0], 'className'>;

/** ¿Sigue abierta la hoja del paso? En computadora se queda puesta mientras se va (`CuentaPersona`). */
export const PasoAbierto = createContext(true);

/**
 * ¿Van los renglones de apoyo de hoy? En computadora y en tableta (ventana, desde 600) sí; en celular, uno solo (ELECCIONES-P10,
 * «Hoja por hoja»). Los pasos se abren al tocar, ya hidratados: el ancho se sabe desde el primer dibujo.
 */
function useApoyoLargo(pc: boolean): boolean {
  const ventana = useVentana();
  return pc || ventana === true;
}

/**
 * Los renglones de apoyo de «El nombre y el correo», «¿Desactivar?» y «¿Cancelar la invitación?»: sueltos y al centro, sin
 * tarjeta, en todos los anchos (`U.plano`, def\permisos.cjs:15; `desactivar-normal-768`; el usuario, 2026-12-11). Cada uno
 * es un renglón de `CuerpoHojaD33`, a 8 uno de otro.
 */
function Apoyo({ children }: { children: ReactNode }) {
  return <>{children}</>;
}

/** La ficha va sin el círculo del ícono arriba (en el panel solo lo lleva la `Sheet`, con `data-icono`). */
export const SIN_ICONO_FICHA = '[&_[data-icono]]:hidden';

/**
 * La ficha en celular y tableta (la hoja de la persona): rueda solo la lista y lo demás se queda a la vista. La lista toma el
 * alto que deja el tope de la hoja (85 % en celular, 86 % en tableta) y no una resta fija, así llega justo al tope con el título
 * en uno o en dos renglones y con o sin el renglón de la solicitud (Fable, sesión 4: 708 contra 717 del dibujo a 390). Lo que
 * se desplaza en la `Sheet` deja de rodar y se vuelve columna; los dos cuerpos (el de la persona y el del paso) se encogen y,
 * del paso, solo la lista. En computadora, como antes (la lista larga ahí está apartada para Fable).
 */
export const RUEDA_SOLO_LA_LISTA_FICHA = [
  'max-lg:[&_[data-desplaza]]:flex max-lg:[&_[data-desplaza]]:flex-col max-lg:[&_[data-desplaza]]:overflow-hidden',
  'max-lg:[&_[data-desplaza]>div]:min-h-0 max-lg:[&_[data-desplaza]>div>div]:min-h-0',
  'max-lg:[&_[data-desplaza]>div>div>:not([data-lista])]:shrink-0 max-lg:[&_[data-desplaza]_[data-lista]]:min-h-0',
].join(' ');

/**
 * Un paso de la cuenta: en celular cambia la hoja de la persona (título, ícono y cuerpo); en computadora abre la suya. `className`: la de la hoja.
 * La ficha pasa su ícono pero lo esconde (`SIN_ICONO_FICHA`).
 */
export function MarcoPaso({ pc, alCerrar, encabezado, cuerpo, className }: { pc: boolean; alCerrar: () => void; encabezado: Encabezado; cuerpo: Cuerpo; className?: string }) {
  const abierto = use(PasoAbierto);
  if (pc) return <HojaD33 open={abierto} onOpenChange={(o) => !o && alCerrar()} {...encabezado} {...cuerpo} className={className} />;
  return (
    <>
      <CambiaEncabezado {...encabezado} />
      <CuerpoHojaD33 {...cuerpo} />
    </>
  );
}

/**
 * Guardar de una hoja: uno a la vez; si algo falla, la frase del servidor (o la de sin internet) y, si lo dice, qué campo. Si
 * ya se salió de la cuenta (Atrás, mientras guardaba), lo dice un aviso con el nombre de la persona.
 */
export function useGuardado(persona: string, alGuardar: (si: boolean) => void) {
  const [guardando, setGuardando] = useState(false);
  const [fallo, setFallo] = useState<{ mensaje: string; campo?: string } | null>(null);
  const aLaVista = useRef(false);
  useEffect(() => {
    aLaVista.current = true;
    return () => {
      aLaVista.current = false;
    };
  }, []);
  /** Corre la acción; devuelve su respuesta solo si salió bien. Mientras, la hoja no se cierra (`alGuardar`). */
  async function correr<T>(accion: () => Promise<ActionResult<T>>): Promise<Extract<ActionResult<T>, { ok: true }> | null> {
    setFallo(null);
    setGuardando(true);
    alGuardar(true);
    const r = await intentar(accion);
    alGuardar(false);
    setGuardando(false);
    if (r?.ok) return r;
    if (aLaVista.current) setFallo({ mensaje: textoDeFallo(r), campo: r?.field });
    else toast.error(`${persona}: ${textoDeFallo(r)}`);
    return null;
  }
  return { guardando, fallo, limpiar: () => setFallo(null), correr };
}

/**
 * El principal y «No, …»: mientras guarda, solo el principal (`b1va`, p5-v2.js:289). Sin `no`, solo el principal: el paso
 * lleva la ✕ (D-69; crítica 1, 2026-12-15).
 */
function Botones({ texto, guardando, apagado = false, form, onClick, no, alCerrar }: {
  texto: string;
  guardando: boolean;
  apagado?: boolean;
  /** El formulario que manda este botón; sin él, `onClick`. */
  form?: string;
  onClick?: () => void;
  no?: string;
  alCerrar: () => void;
}) {
  return (
    <BotonesHoja
      principal={
        <Button type={form ? 'submit' : 'button'} form={form} onClick={onClick} disabled={apagado} loading={guardando}>
          {guardando ? 'Guardando…' : texto}
        </Button>
      }
      secundario={
        guardando || !no ? undefined : (
          <Button variant="secondary" onClick={alCerrar}>
            {no}
          </Button>
        )
      }
    />
  );
}

type Base = { cuenta: CuentaVista; pc: boolean; alCerrar: () => void; /** Avisa que empezó o terminó de guardar. */ alGuardar: (si: boolean) => void };

/** Por qué no se puede cambiar su correo, o a quién le llega si se cambia (un renglón, spec 3). */
function apoyoDelCorreo(c: CuentaVista, puede: boolean): string {
  if (!puede) return 'Su correo lo cambia Soporte.';
  return c.estado === 'invitada' ? 'Si cambias el correo, la invitación le llega al nuevo.' : 'Si cambias el correo, le llega uno para confirmarlo.';
}

export function PasoDatos({ cuenta, pc, alCerrar, alGuardar, puedeCambiarCorreo }: Base & { puedeCambiarCorreo: boolean }) {
  const router = useRouter();
  const id = useId();
  const [nombre, setNombre] = useState(cuenta.nombre);
  const [correo, setCorreo] = useState(cuenta.correo);
  const g = useGuardado(cuenta.nombre, alGuardar);
  const largo = useApoyoLargo(pc);
  const campoQueFallo = g.fallo?.campo;
  useEffect(() => {
    if (campoQueFallo) document.getElementById(`${id}-${campoQueFallo === 'email' ? 'correo' : 'nombre'}`)?.focus();
  }, [campoQueFallo, id]);
  const correoFijo = !puedeCambiarCorreo;
  const nombreCambio = nombre.trim() !== cuenta.nombre;
  const correoCambio = !correoFijo && correo.trim().toLowerCase() !== cuenta.correo.toLowerCase();

  async function guardar(e: FormEvent) {
    e.preventDefault();
    if (g.guardando || (!nombreCambio && !correoCambio)) return;
    let listo = 'Listo, ya quedó.';
    if (nombreCambio) {
      const r = await g.correr(() => updateMemberAction(cuenta.id, { name: nombre.trim() }));
      router.refresh(); // si luego falla el correo, su nombre ya quedó: la hoja parte del nuevo
      if (!r) return;
    }
    if (correoCambio) {
      const nuevo = correo.trim();
      const r = await g.correr(() => changeEmailAction(cuenta.id, nuevo));
      router.refresh(); // también si falló: de una invitada, el correo ya cambió aunque la invitación no saliera
      if (!r) return;
      quitarAvisoDeInvitacion(cuenta.id);
      listo = r.data === 'invitacion' ? `Listo. Le mandamos la invitación a ${nuevo}.` : `Listo. Le mandamos un enlace a ${nuevo} para que lo confirme.`;
    }
    alCerrar();
    avisarListo(listo);
  }

  return (
    <MarcoPaso
      pc={pc}
      alCerrar={alCerrar}
      // Con ✕ y sin «No, dejarlos así»: cerrarla regresa a la persona, como hacía (D-69; crítica 1, 2026-12-15). Mientras
      // guarda, sin ✕.
      encabezado={{ icono: <Pencil />, titulo: `El nombre y el correo de ${cuenta.nombre}`, sinSalida: !g.guardando }}
      cuerpo={{
        children: (
          <form id={id} onSubmit={guardar} noValidate className="flex flex-col gap-2.5">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor={`${id}-nombre`}>Nombre</Label>
              <Input
                id={`${id}-nombre`}
                value={nombre}
                maxLength={60}
                autoComplete="off"
                aria-invalid={g.fallo?.campo === 'name' || undefined}
                aria-describedby={describedBy(g.fallo?.campo === 'name' && `${id}-error`)}
                onChange={(e) => {
                  setNombre(e.target.value);
                  g.limpiar();
                }}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor={`${id}-correo`}>Correo</Label>
              <Input
                id={`${id}-correo`}
                type="email"
                value={correo}
                readOnly={correoFijo}
                autoComplete="off"
                aria-invalid={g.fallo?.campo === 'email' || undefined}
                aria-describedby={describedBy(g.fallo?.campo === 'email' && `${id}-error`)}
                onChange={(e) => {
                  setCorreo(e.target.value);
                  g.limpiar();
                }}
              />
            </div>
          </form>
        ),
        // En celular, un renglón: si falta que confirme su correo, ese (es el que importa); si no, el del correo (def\permisos.cjs:170).
        apoyo: [
          <Apoyo key="correo">
            {(largo || !cuenta.correoPorConfirmar) && <Pie icono={<Mail />}>{apoyoDelCorreo(cuenta, puedeCambiarCorreo)}</Pie>}
            {cuenta.correoPorConfirmar && <Pie icono={<Mail />}>{`Falta que confirme ${cuenta.correoPorConfirmar}.`}</Pie>}
          </Apoyo>,
        ],
        error: g.fallo?.mensaje,
        idError: `${id}-error`,
        botones: <Botones texto="Guardar" form={id} guardando={g.guardando} apagado={(!nombreCambio && !correoCambio) || !nombre.trim()} alCerrar={alCerrar} />,
      }}
    />
  );
}

export type FichaElegible = { id: string; nombre: string; /** Su foto; sin ella, su inicial. */ fotoUrl?: string | null };

/**
 * Ligarla con su ficha del equipo: las tarjetas de «Su puesto» (`b5h-rad`, p5-linea.css:458-464), sin segunda línea. En celular y
 * tableta (bloque 10, def\permisos.cjs:156) rueda solo la lista y el título y los botones se quedan a la vista: lo que se resta
 * es lo demás de la hoja (en celular, del 85 %: la manija, el título, los botones uno sobre otro y los rellenos;
 * en tableta, del 86 %: el título y los botones en renglón), y el renglón de la solicitud si sale. Si cambiarla retira la
 * solicitud en revisión (`seRetira`), pregunta con su «No, dejarla así» y sin ✕; si no, con ✕ y sin el «No»; al elegir, se
 * turnan (D-69; crítica 1, 2026-12-15). Mientras guarda, sin ✕. Cada ficha con su foto o su inicial, renglones de 72
 * (`b5h-rad`, linea.css:2404, con el círculo de 40).
 */
export function PasoFicha({ cuenta, pc, alCerrar, alGuardar, fichas, solicitudAbierta }: Base & { fichas: FichaElegible[]; solicitudAbierta: boolean }) {
  const router = useRouter();
  const nombreDelGrupo = useId();
  const hoy = cuenta.ficha?.id ?? '';
  const [elegida, setElegida] = useState(hoy);
  const g = useGuardado(cuenta.nombre, alGuardar);
  const opciones: FichaElegible[] = [{ id: '', nombre: 'Todavía no tiene ficha' }, ...fichas];
  const seRetira = solicitudAbierta && elegida !== hoy;

  async function guardar() {
    const r = await g.correr(() => linkTeamMemberAction(cuenta.id, elegida || null));
    router.refresh(); // también si falló: la ficha que tomó otra persona sale de la lista
    if (!r) return;
    alCerrar();
    avisarListo(seRetira ? 'Listo. Se retiró la solicitud que tenía en revisión.' : 'Listo, ya quedó.');
  }

  return (
    <MarcoPaso
      pc={pc}
      alCerrar={alCerrar}
      // Sin ícono arriba: el título bajo la manija y al centro (`ficha-normal-390` y `-768`; def\permisos.cjs:148, sin `em`).
      // El ícono se pasa para que la `Sheet` centre el título, pero no se ve (`SIN_ICONO_FICHA`; en celular y tableta lo pone
      // la hoja de la persona, `cuenta-persona.tsx`).
      encabezado={{ icono: <UserRound />, titulo: `La ficha de ${cuenta.nombre} en el equipo`, sinSalida: !seRetira && !g.guardando }}
      className={SIN_ICONO_FICHA}
      cuerpo={{
        children: (
          // En celular y tableta su alto lo da la hoja de la persona (`RUEDA_SOLO_LA_LISTA_FICHA`, por `data-lista`). Un grupo de
          // radios y no un `fieldset`: Chrome no recorta un `fieldset` (ni lo de adentro) al alto que le da la columna.
          // `-m-1 p-1`: el anillo del foco y el borde de la elegida no se cortan al rodar.
          <div
            role="radiogroup"
            aria-label="¿Cuál es su ficha en el equipo?"
            data-lista=""
            className="-m-1 flex flex-col gap-2.5 overflow-y-auto overscroll-contain p-1 *:shrink-0 lg:overflow-visible"
          >
            {opciones.map((f) => (
              <label
                key={f.id || 'ninguna'}
                className={cn(
                  'flex cursor-pointer items-center gap-3.5 rounded-[1rem] bg-surface p-4 text-base leading-[1.4] font-medium shadow-[inset_0_0_0_1px_var(--line-2)] has-checked:shadow-[inset_0_0_0_2px_var(--ink)] has-focus-visible:ring-2 has-focus-visible:ring-(--em) has-focus-visible:ring-offset-2 has-focus-visible:ring-offset-background',
                  'motion-safe:transition-[transform,box-shadow] motion-safe:duration-[160ms] motion-safe:ease-ui motion-safe:active:scale-[.98] lg:motion-safe:not-has-checked:hover:-translate-y-0.5',
                )}
              >
                <input
                  type="radio"
                  name={nombreDelGrupo}
                  checked={elegida === f.id}
                  onChange={() => {
                    setElegida(f.id);
                    g.limpiar();
                  }}
                  className="size-[1.375rem] shrink-0 appearance-none rounded-full shadow-[inset_0_0_0_1.5px_var(--line-2)] outline-none checked:bg-ink checked:shadow-[inset_0_0_0_1.5px_var(--ink),inset_0_0_0_5px_var(--surface)]"
                />
                {/* Su foto o su inicial, de 40, en marfil oscuro y 500 16 (def\permisos.cjs:146); «Todavía no tiene ficha», sin. */}
                {f.id && <Avatar name={f.nombre} src={f.fotoUrl} className="size-10 bg-[#efe6d6] text-base leading-none font-medium" />}
                <span className="min-w-0 wrap-anywhere">{f.nombre}</span>
              </label>
            ))}
          </div>
        ),
        apoyo: seRetira
          ? [
              // Suelto, sin tarjeta, entre la lista y «Guardar» (dibujo `ficha-solicitud-390`), como el apoyo de las demás hojas de la cuenta.
              <Pie key="solicitud" icono={<TriangleAlert />}>Si cambias su ficha, se retira la solicitud que tiene en revisión.</Pie>,
            ]
          : [],
        error: g.fallo?.mensaje,
        botones: <Botones texto="Guardar" onClick={() => void guardar()} guardando={g.guardando} apagado={elegida === hoy} no={seRetira ? 'No, dejarla así' : undefined} alCerrar={alCerrar} />,
      }}
    />
  );
}

export function PasoDesactivar({ cuenta, pc, alCerrar, alGuardar }: Base) {
  const router = useRouter();
  const g = useGuardado(cuenta.nombre, alGuardar);
  const largo = useApoyoLargo(pc);
  async function desactivar() {
    if (!(await g.correr(() => setActiveAction(cuenta.id, false)))) return;
    quitarAvisoDeInvitacion(cuenta.id);
    alCerrar();
    avisarListo(
      `Listo. ${cuenta.nombre} ya no puede entrar.`,
      async () => {
        const d = await setActiveAction(cuenta.id, true);
        router.refresh();
        return d;
      },
      () => `Listo. ${cuenta.nombre} puede entrar otra vez.`,
    );
    router.refresh();
  }
  return (
    <MarcoPaso
      pc={pc}
      alCerrar={alCerrar}
      encabezado={{ icono: <TriangleAlert />, titulo: `¿Desactivar la cuenta de ${cuenta.nombre}?` }}
      cuerpo={{
        // En celular queda el renglón que quita el miedo; que ya no entra lo dice el título (def\permisos.cjs:180).
        apoyo: [
          <Apoyo key="que-pasa">
            {largo && <Pie icono={<Lock />}>Ya no va a poder entrar al panel.</Pie>}
            {largo && <Pie icono={<CircleCheck />}>Lo que hizo se queda como está.</Pie>}
            <Pie icono={<RefreshCw />}>La puedes activar de nuevo cuando quieras.</Pie>
          </Apoyo>,
        ],
        error: g.fallo?.mensaje,
        botones: <Botones texto="Sí, desactivarla" onClick={() => void desactivar()} guardando={g.guardando} no="No, dejarla" alCerrar={alCerrar} />,
      }}
    />
  );
}

/** Cancelar la invitación: la cuenta queda desactivada y la página ofrece «Volver a invitarla» (duda 3). Sin «Deshacer»: su enlace ya no sirve. */
export function PasoCancelar({ cuenta, pc, alCerrar, alGuardar }: Base) {
  const router = useRouter();
  const g = useGuardado(cuenta.nombre, alGuardar);
  async function cancelar() {
    if (!(await g.correr(() => setActiveAction(cuenta.id, false)))) return;
    quitarAvisoDeInvitacion(cuenta.id);
    alCerrar();
    avisarListo(`Listo. Se canceló la invitación de ${cuenta.nombre}.`);
    router.refresh();
  }
  return (
    <MarcoPaso
      pc={pc}
      alCerrar={alCerrar}
      encabezado={{ icono: <TriangleAlert />, titulo: `¿Cancelar la invitación de ${cuenta.nombre}?` }}
      cuerpo={{
        apoyo: [
          <Apoyo key="enlace">
            <Pie icono={<Mail />}>{cuenta.invitacion ? 'El enlace que le mandamos deja de servir.' : 'Todavía no le llega ningún correo.'}</Pie>
          </Apoyo>,
        ],
        error: g.fallo?.mensaje,
        botones: <Botones texto="Sí, cancelarla" onClick={() => void cancelar()} guardando={g.guardando} no="No, dejarla" alCerrar={alCerrar} />,
      }}
    />
  );
}
