'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ConfirmDialog } from '@/components/kit/confirm-dialog';
import { blocksNavigation, isSaveShortcut } from '@/components/shell/link-guard';
import { Button } from '@/components/ui/button';
import { useUnsavedGuard } from '@/lib/hooks/use-unsaved-guard';
import { cn } from '@/lib/utils';

export const CAMBIA_ALGO_PRIMERO = 'Cambia algo primero';
/** Marca del botón de guardar: ahí va el foco si un guardado falla sin campo marcado. */
export const GUARDAR_ATTR = 'data-guardar';

type Textos = { texto?: string; textoGuardando?: string; sinCambios?: string };

/** Lo que dice el botón: guardando, con cambios o sin cambios. */
export function textoGuardar({
  cambios,
  guardando,
  texto = 'Guardar',
  textoGuardando = 'Guardando…',
  sinCambios = CAMBIA_ALGO_PRIMERO,
}: { cambios: boolean; guardando: boolean } & Textos): string {
  if (guardando) return textoGuardando;
  return cambios ? texto : sinCambios;
}

/**
 * Guardar al final de la pantalla (duda 6; dibujo del bloque 5: Estudio, la ficha, Mi perfil y Cuenta): al centro, el
 * principal de la línea; apagado con «Cambia algo primero» mientras no hay cambios; sin «Descartar». Es el `submit`
 * del formulario de la pantalla (así pasan `required` y los límites de LimitedField); `form` es el id del formulario
 * si el botón queda fuera de él. `apagado`: otra razón para no guardar todavía (por ejemplo, un interruptor guardando).
 */
export function BotonGuardar({
  cambios,
  guardando,
  apagado = false,
  form,
  className,
  ...textos
}: { cambios: boolean; guardando: boolean; apagado?: boolean; form?: string; className?: string } & Textos) {
  return (
    <div className={cn('flex justify-center', className)}>
      <Button type="submit" form={form} disabled={!cambios || apagado} loading={guardando} data-guardar="">
        {textoGuardar({ cambios, guardando, ...textos })}
      </Button>
    </div>
  );
}

/** Después de un guardado que falló: el foco al primer campo marcado; si no hay, a un aviso que pide decidir algo (`data-savebar-focus`, el de cambio ajeno); si tampoco, al botón de guardar. */
export function enfocarElError() {
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      const el =
        document.querySelector<HTMLElement>('main [aria-invalid="true"]') ??
        document.querySelector<HTMLElement>('main [data-savebar-focus]') ??
        document.querySelector<HTMLElement>(`[${GUARDAR_ATTR}]`);
      el?.focus();
    }),
  );
}

/** ¿Este clic sale de la pantalla con cambios sin guardar? Da la dirección a la que iba (ruta, búsqueda y #), o null si no hay que preguntar. Sin navegador: se prueba. */
export function destinoAlSalir(clic: Parameters<typeof blocksNavigation>[0], enlace: Parameters<typeof blocksNavigation>[1], aqui: string): string | null {
  if (!blocksNavigation(clic, enlace, aqui)) return null;
  const a = new URL(enlace.href, aqui);
  return a.pathname + a.search + a.hash;
}

/** `volverA`: a dónde va el foco al cerrar la hoja; sin él, a lo que estaba enfocado al abrirla (la ✕, el enlace). */
type Pregunta = (salir: () => void, volverA?: HTMLElement | null) => void;
/** La pregunta de la pantalla que hoy tiene cambios sin guardar (una a la vez; la registra su `PreguntaAlSalir`). */
let pregunta: Pregunta | null = null;

/** Lo llama `PreguntaAlSalir` mientras hay cambios. Devuelve con qué quitarla; quitar una vieja no quita la de otra pantalla. */
export function registrarSalida(p: Pregunta): () => void {
  pregunta = p;
  return () => {
    if (pregunta === p) pregunta = null;
  };
}

/**
 * La ✕ y el gesto de regresar (`useRegresar`, 3.4) y el buscador salen por aquí: con cambios sin guardar, abre la misma
 * hoja «¿Salir sin guardar?» que un enlace y da `true` (`salir` corre solo si confirman); sin cambios da `false` y quien
 * llama sale. `volverA` es para quien se cierra al preguntar (el buscador): lo enfocado al abrir la hoja ya no existe, así
 * que al cerrarla el foco va ahí. Sin navegador: se prueba.
 */
export function pedirSalir(salir: () => void, volverA?: HTMLElement | null): boolean {
  if (!pregunta) return false;
  pregunta(salir, volverA);
  return true;
}

/**
 * A dónde va el foco cuando termina de irse la hoja «¿Salir sin guardar?» (`finalFocus` de Base UI, que lo pregunta al
 * final): a `volver` si sigue en la página o, si no, a lo que estaba enfocado al abrirla. Si confirmaron y, mientras la
 * hoja se iba, la salida ya dejó el foco en otro lado (la hija que se cerró, `enfocarAlCerrar`), `false`: no se lo quita.
 */
export function focoTrasPregunta(doc: Pick<Document, 'activeElement' | 'body'>, confirmada: boolean, volver: HTMLElement | null): HTMLElement | boolean {
  const activo = doc.activeElement;
  if (confirmada && activo && activo !== doc.body && !activo.closest('[role="alertdialog"]')) return false;
  return volver?.isConnected ? volver : true;
}

type Escuchable = Pick<EventTarget, 'addEventListener' | 'removeEventListener'>;
type Atributos = Pick<Element, 'hasAttribute' | 'getAttribute'>;
type Formulario = { elements: ArrayLike<Atributos>; requestSubmit: (boton?: HTMLElement | null) => void };

/** El botón de guardar del formulario (`BotonGuardar`, marcado con `data-guardar`; `elements` también trae el que está fuera con `form=`). */
export function botonGuardarDe(form: Pick<Formulario, 'elements'>): Atributos | null {
  return Array.from(form.elements).find((el) => el.hasAttribute(GUARDAR_ATTR)) ?? null;
}

/** ¿Tocar ese botón guardaría ahora? Apagado (sin cambios o `apagado`) da `disabled`; guardando, `aria-disabled` y `aria-busy` (sigue enfocable). */
export function botonGuarda(boton: Atributos): boolean {
  return !boton.hasAttribute('disabled') && boton.getAttribute('aria-disabled') !== 'true' && boton.getAttribute('aria-busy') !== 'true';
}

/**
 * Los escuchas de `PreguntaAlSalir` mientras hay cambios; devuelve con qué quitarlos. Aparte del componente para
 * probarlos sin navegador. `abrir` abre la hoja con lo que se hará si dicen «Salir sin guardar»; con la hoja ya abierta
 * (`hojaAbierta`) no se abre otra ni se cambia a dónde iba. Ctrl S sigue las reglas del botón de guardar: no guarda si
 * está apagado o guardando, ni con la hoja u otro diálogo abiertos.
 */
export function escucharSalida(o: {
  doc: Escuchable;
  win: Escuchable;
  aqui: () => string;
  ir: (destino: string) => void;
  abrir: (salir: () => void, volverA?: HTMLElement | null) => void;
  hojaAbierta: () => boolean;
  dialogoAbierto: () => boolean;
  form?: React.RefObject<Formulario | null>;
}): () => void {
  const abrirUna: Pregunta = (salir, volverA) => {
    if (!o.hojaAbierta()) o.abrir(salir, volverA);
  };
  const quitar = registrarSalida(abrirUna);
  const alTocar = (e: MouseEvent) => {
    const t = e.target as Partial<Element> | null;
    const a = typeof t?.closest === 'function' ? t.closest('a[href]') : null;
    // Solo enlaces HTML (el href de un <a> de SVG no es texto).
    if (!a || typeof (a as HTMLAnchorElement).href !== 'string') return;
    // Si otro escucha ya lo detuvo (otra PreguntaAlSalir), destinoAlSalir da null: una sola hoja.
    const ir = destinoAlSalir(e, { href: (a as HTMLAnchorElement).href, target: a.getAttribute('target'), download: a.hasAttribute('download') }, o.aqui());
    if (ir === null) return;
    e.preventDefault();
    e.stopPropagation();
    abrirUna(() => o.ir(ir));
  };
  const alTeclear = (e: KeyboardEvent) => {
    if (!isSaveShortcut(e, o.hojaAbierta() || o.dialogoAbierto())) return;
    e.preventDefault();
    const f = o.form?.current;
    if (!f) return;
    const boton = botonGuardarDe(f);
    if (!boton) {
      f.requestSubmit(); // Un formulario sin BotonGuardar: como antes.
      return;
    }
    if (botonGuarda(boton)) f.requestSubmit(boton as HTMLElement);
  };
  o.doc.addEventListener('click', alTocar as EventListener, true);
  o.win.addEventListener('keydown', alTeclear as EventListener);
  return () => {
    quitar();
    o.doc.removeEventListener('click', alTocar as EventListener, true);
    o.win.removeEventListener('keydown', alTeclear as EventListener);
  };
}

/** Lo que hace «Salir sin guardar»: primero avisa a la pantalla (`alSalir`) y luego sale. La pantalla sigue montada hasta que carga la otra: si algo suyo contesta mientras tanto, ya sabe que se va. */
export function salirSinGuardar(salir: (() => void) | null, alSalir?: () => void) {
  alSalir?.();
  salir?.();
}

/**
 * Con cambios sin guardar, salir pregunta (duda 6), siempre con la misma hoja «¿Salir sin guardar?»: un enlace del panel,
 * la ✕, el gesto de regresar y el buscador (por `pedirSalir`); cerrar o recargar la pestaña, el aviso del navegador;
 * Ctrl S / ⌘ S toca el botón de guardar del formulario (no si está apagado o guardando, ni con un diálogo abierto, ni
 * mientras se compone un acento). Una por pantalla, junto a su formulario (si hay dos, como en Cuenta, sus `cambios` no
 * van prendidos a la vez). Límite: el botón Atrás del navegador y lo que navega desde código sin pasar por `pedirSalir`
 * no preguntan. `alSalir` (opcional) avisa que confirmaron, por cualquiera de esos caminos: para la pantalla que, al
 * terminar de guardar, lleva a otro lado y no debe ganarle a la salida.
 */
export function PreguntaAlSalir({ cambios, form, alSalir }: { cambios: boolean; form?: React.RefObject<HTMLFormElement | null>; alSalir?: () => void }) {
  const router = useRouter();
  // Lo que se hace si dicen «Salir sin guardar»: ir al enlace, o lo que pidió la ✕ o el gesto. El ref lo sabe al
  // instante (antes del siguiente render) para no abrir dos veces.
  const [salida, setSalida] = useState<(() => void) | null>(null);
  const pendiente = useRef<(() => void) | null>(null);
  // A dónde vuelve el foco al cerrar la hoja (`pedirSalir` del buscador); se pone al abrirla y no se borra al cerrar:
  // Base UI lo lee al terminar de cerrarse.
  const volver = useRef<HTMLElement | null>(null);
  const confirmada = useRef(false);
  const poner = useCallback((s: (() => void) | null) => {
    pendiente.current = s;
    setSalida(() => s);
  }, []);
  const abrir = useCallback<Pregunta>(
    (s, volverA) => {
      volver.current = volverA ?? null;
      confirmada.current = false;
      poner(s);
    },
    [poner],
  );
  useUnsavedGuard(cambios);

  useEffect(() => {
    if (!cambios) return;
    return escucharSalida({
      doc: document,
      win: window,
      aqui: () => window.location.href,
      ir: (destino) => router.push(destino),
      abrir,
      hojaAbierta: () => pendiente.current !== null,
      dialogoAbierto: () => !!document.querySelector('[role="dialog"], [role="alertdialog"], dialog[open]'),
      form,
    });
  }, [cambios, form, router, abrir]);

  return (
    <ConfirmDialog
      open={salida !== null}
      tone="default"
      title="¿Salir sin guardar?"
      body="Se pierde lo que cambiaste."
      confirmLabel="Salir sin guardar"
      finalFocus={() => focoTrasPregunta(document, confirmada.current, volver.current)}
      onCancel={() => poner(null)}
      onConfirm={() => {
        const s = pendiente.current;
        confirmada.current = true;
        poner(null);
        salirSinGuardar(s, alSalir);
      }}
    />
  );
}
