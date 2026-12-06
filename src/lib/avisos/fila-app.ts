import type { PushState } from '@/components/alumna/avisos/push-cliente';

/** El renglón «En la app» de Elegir qué me avisan (spec 2A, sección 5; I4): el interruptor es de la cuenta, el permiso de este aparato. */
export type FilaApp = 'prendido' | 'apagado' | 'apagado-pide' | 'falta-aqui' | 'bloqueado' | 'instalar' | 'no-disponible';

export function filaApp(app: boolean, push: PushState): FilaApp {
  if (push === 'bloqueado' || push === 'instalar' || push === 'no-disponible') return push;
  if (app) return push === 'activo' ? 'prendido' : 'falta-aqui';
  return push === 'activo' ? 'apagado' : 'apagado-pide';
}
