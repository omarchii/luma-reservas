'use client';

import { useEffect } from 'react';
import { UNSAVED_LEAVE } from '@/lib/messages';

/**
 * Con cambios sin guardar: avisa al cerrar la pestaña y pregunta antes de seguir un enlace de la página.
 * Límites: no atrapa el botón Atrás del navegador ni la navegación desde código (`router.push`).
 *
 * Con `links: false` solo queda el aviso al cerrar la pestaña: lo usa la barra de guardar (useSaveBar),
 * porque ahí los enlaces los detiene el armazón y la barra parpadea en vez de preguntar.
 */
export function useUnsavedGuard(dirty: boolean, { links = true }: { links?: boolean } = {}) {
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    const ask = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const link = e.target instanceof Element ? e.target.closest('a[href]') : null;
      if (!link || (link.getAttribute('target') ?? '_self') !== '_self') return;
      if ((link.getAttribute('href') ?? '').startsWith('#')) return;
      if (!window.confirm(UNSAVED_LEAVE)) {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    window.addEventListener('beforeunload', warn);
    if (links) document.addEventListener('click', ask, true);
    return () => {
      window.removeEventListener('beforeunload', warn);
      document.removeEventListener('click', ask, true);
    };
  }, [dirty, links]);
}
