import { isSaveShortcut } from '@/components/shell/link-guard';

/**
 * Ctrl S / ⌘ S dentro de una hoja de Cuenta (nombre o contraseña). `PreguntaAlSalir` no guarda con un diálogo abierto
 * y en Cuenta los cambios solo existen con la hoja abierta: aquí sí guarda, si `puede` (no apagado ni guardando).
 * Siempre se detiene el «Guardar como» del navegador. Mismo arreglo que la hoja de Estudio (5.3, `teclas-hoja.ts`).
 */
export function guardarConTeclas(
  e: { key: string; ctrlKey: boolean; metaKey: boolean; altKey: boolean; shiftKey: boolean; nativeEvent: { isComposing: boolean }; preventDefault: () => void },
  guardar: () => void,
  puede: boolean,
): void {
  const { key, ctrlKey, metaKey, altKey, shiftKey } = e;
  if (!isSaveShortcut({ key, ctrlKey, metaKey, altKey, shiftKey, isComposing: e.nativeEvent.isComposing }, false)) return;
  e.preventDefault();
  if (puede) guardar();
}
