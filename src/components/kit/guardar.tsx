'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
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

type Pregunta = (salir: () => void) => void;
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
 * La ✕ y el gesto de regresar (`useRegresar`, 3.4) salen por aquí: con cambios sin guardar, abre la misma hoja
 * «¿Salir sin guardar?» que un enlace y da `true` (`salir` corre solo si confirman); sin cambios da `false` y quien
 * llama sale. Sin navegador: se prueba.
 */
export function pedirSalir(salir: () => void): boolean {
  if (!pregunta) return false;
  pregunta(salir);
  return true;
}

/**
 * Con cambios sin guardar, salir pregunta (duda 6), siempre con la misma hoja «¿Salir sin guardar?»: un enlace del panel,
 * la ✕ y el gesto de regresar (por `pedirSalir`); cerrar o recargar la pestaña, el aviso del navegador; Ctrl S / ⌘ S
 * envía `form` (no con un diálogo abierto ni mientras se compone un acento). Una por pantalla, junto a su formulario (si
 * hay dos, como en Cuenta, sus `cambios` no van prendidos a la vez). Límite: el botón Atrás del navegador y lo que navega
 * desde código sin pasar por `useRegresar` (el buscador) no preguntan.
 */
export function PreguntaAlSalir({ cambios, form }: { cambios: boolean; form?: React.RefObject<HTMLFormElement | null> }) {
  const router = useRouter();
  // Lo que se hace si dicen «Salir sin guardar»: ir al enlace, o lo que pidió la ✕ o el gesto.
  const [salida, setSalida] = useState<(() => void) | null>(null);
  useUnsavedGuard(cambios, { links: false });

  useEffect(() => {
    if (!cambios) return;
    const quitar = registrarSalida((salir) => setSalida(() => salir));
    const alTocar = (e: MouseEvent) => {
      const a = e.target instanceof Element ? e.target.closest('a[href]') : null;
      if (!(a instanceof HTMLAnchorElement)) return;
      const ir = destinoAlSalir(e, { href: a.href, target: a.getAttribute('target'), download: a.hasAttribute('download') }, window.location.href);
      if (ir === null) return;
      e.preventDefault();
      e.stopPropagation();
      setSalida(() => () => router.push(ir));
    };
    const alTeclear = (e: KeyboardEvent) => {
      const dialogo = !!document.querySelector('[role="dialog"], [role="alertdialog"], dialog[open]');
      if (!isSaveShortcut(e, dialogo)) return;
      e.preventDefault();
      form?.current?.requestSubmit();
    };
    document.addEventListener('click', alTocar, true);
    window.addEventListener('keydown', alTeclear);
    return () => {
      quitar();
      document.removeEventListener('click', alTocar, true);
      window.removeEventListener('keydown', alTeclear);
    };
  }, [cambios, form, router]);

  return (
    <ConfirmDialog
      open={salida !== null}
      tone="default"
      title="¿Salir sin guardar?"
      body="Se pierde lo que cambiaste."
      confirmLabel="Salir sin guardar"
      onCancel={() => setSalida(null)}
      onConfirm={() => {
        const s = salida;
        setSalida(null);
        s?.();
      }}
    />
  );
}
