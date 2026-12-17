import type { ActionResult } from '@/lib/action-result';
import { PASE } from '@/lib/alumna/contrasena-textos';

/** Lo que contesta `guardarContrasenaAction`; `null`, sin respuesta (sin internet o se cortó). */
export type Guardado = ActionResult<{ creada: boolean }> | null;

/**
 * Guarda la contraseña de «Crea tu cuenta» tras el código (Decidido 5). Bien, o corta o muy conocida (`password`): esa
 * respuesta, sin reintento (Decidido en el plan 6). Sin respuesta o con falla del servidor: un reintento. Si el reintento
 * dice que el pase ya no está (`PASE`) tras un primero sin respuesta o con falla del servidor, ese primero pudo haber
 * guardado y perdido su respuesta (el pase se gasta al guardar): `yaTiene` pregunta, con la sesión y sin escribir nada, si
 * ya tiene una contraseña escrita en esta sesión (una de antes no cuenta); si sí, cuenta como guardada (sigue al alta, sin
 * aviso). Si no, lo que dijo el reintento.
 * `yaTiene` no lanza: sin respuesta, `false`.
 */
export async function guardarTrasElCodigo(guardar: () => Promise<Guardado>, yaTiene: () => Promise<boolean>): Promise<Guardado> {
  const primero = await guardar();
  if (primero && (primero.ok || primero.field === 'password')) return primero;
  const segundo = await guardar();
  const sePudoGuardar = !primero || (!primero.ok && primero.field !== PASE);
  if (segundo && !segundo.ok && segundo.field === PASE && sePudoGuardar && (await yaTiene())) return { ok: true, data: { creada: true } };
  return segundo;
}
