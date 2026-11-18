// Sin dependencias del servidor: lo usa también la comparación de "Vas a publicar".
import type { PhotoShape } from '@/lib/photos/process';
import type { PhotoPurpose } from '@/lib/photos/service';

export const GALLERY_SLOTS = [
  { slot: 1, shape: 'retrato', purpose: 'galeria_vertical', label: 'Foto grande de la izquierda' },
  { slot: 2, shape: 'cuadrada', purpose: 'galeria_cuadrada', label: 'Foto de arriba a la derecha' },
  { slot: 3, shape: 'cuadrada', purpose: 'galeria_cuadrada', label: 'Foto de abajo a la derecha' },
] as const satisfies readonly { slot: number; shape: PhotoShape; purpose: PhotoPurpose; label: string }[];
