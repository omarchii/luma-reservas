'use client';

import { PublishDrawer } from './publish-drawer';
import { usePublish } from './publish-provider';

/**
 * El panel lateral de Publicar en computadora, sin la pastilla (respuesta 4 de las dudas de la 3d): lo abren el Inicio
 * y las solicitudes con `openReview`. En «Ver como» no se abre. Quien no publica no lo tiene.
 */
export function PublishReview() {
  const { view, reviewOpen, openReview, closeReview } = usePublish();
  if (!view.canPublish) return null;
  return <PublishDrawer open={reviewOpen && !view.readOnly} onOpenChange={(o) => (o ? openReview() : closeReview())} />;
}
