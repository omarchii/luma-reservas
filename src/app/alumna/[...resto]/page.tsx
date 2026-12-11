import type { Metadata } from 'next';
import { notFound } from 'next/navigation';

// Aquí y no en not-found.tsx: con notFound() Next usa el título de la página que lo llama.
export const metadata: Metadata = { title: 'No encontramos esa página' };

/**
 * Toda dirección de la alumna que no es de otra página: responde 404 con `alumna/not-found.tsx`. Sin esto, Next pone la
 * de la raíz, que es la del panel (D-60: una por lado). Así la 404 sabe de qué lado está por su carpeta y no tiene que
 * leer la dirección de la petición, que volvería dinámicas todas las páginas.
 */
export default function NoExiste() {
  notFound();
}
