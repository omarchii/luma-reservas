'use client';

import { useEffect, useRef } from 'react';

const KEY = 'luma:aviso';
/** `avisarAhora`: el aviso es para esta misma pantalla, que ya está puesta (lleva la `clave` en `detail`). */
const AHORA = 'luma:aviso-ahora';

/**
 * Deja el aviso de «listo» para la siguiente pantalla (cambiar de clase termina en Mis clases). `clave`: otra llave para
 * otro lector (el «Gracias…» de aceptar los textos lo lee el armazón, no Mis clases).
 */
export function dejarAviso(texto: string, clave = KEY) {
  try {
    sessionStorage.setItem(clave, texto);
  } catch {
    // Sin almacenamiento (modo privado estricto): se pierde el aviso, no el cambio.
  }
}

/**
 * El aviso de «listo» para la pantalla de ahora, sin recargar: lo deja como `dejarAviso` y avisa a quien lo lee con esa
 * `clave` (la hoja de «Ya entraste» guarda y el «Listo» sale en la página a la que iba, el mismo `AvisoAlLlegar`).
 */
export function avisarAhora(texto: string, clave = KEY) {
  dejarAviso(texto, clave);
  window.dispatchEvent(new CustomEvent(AHORA, { detail: clave }));
}

/**
 * En Mis clases: al llegar, pasa una vez a `avisar` el aviso que dejó la pantalla anterior. Lo enseña el `AvisoListo` de
 * la pantalla, el mismo de sus otros avisos: si enseguida pasa otra cosa, el nuevo reemplaza a este (nunca dos a la vez).
 */
export function useAvisoAlVolver(avisar: (texto: string) => void, clave = KEY) {
  const avisarRef = useRef(avisar);
  useEffect(() => {
    avisarRef.current = avisar;
  });
  useEffect(() => {
    const leer = () => {
      try {
        const t = sessionStorage.getItem(clave);
        if (!t) return;
        sessionStorage.removeItem(clave);
        // Se lee una sola vez, ya en el navegador (en el servidor no hay sessionStorage).
        avisarRef.current(t);
      } catch {
        // Igual que arriba.
      }
    };
    leer();
    // Y otra vez cada que `avisarAhora` deja uno con esta llave para la pantalla de ahora.
    const ahora = (e: Event) => {
      if ((e as CustomEvent<string>).detail === clave) leer();
    };
    window.addEventListener(AHORA, ahora);
    return () => window.removeEventListener(AHORA, ahora);
  }, [clave]);
}
