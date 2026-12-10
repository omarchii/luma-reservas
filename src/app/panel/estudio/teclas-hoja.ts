import { botonGuarda, botonGuardarDe } from '@/components/kit/guardar';
import { isSaveShortcut } from '@/components/shell/link-guard';

type Tecla = Parameters<typeof isSaveShortcut>[0] & { preventDefault: () => void };
type Formulario = Parameters<typeof botonGuardarDe>[0] & { requestSubmit: (boton?: HTMLElement | null) => void };

/**
 * Ctrl S / ⌘ S dentro de la hoja de una tarjeta de Estudio. Los cambios de Estudio solo existen con la hoja abierta y
 * `PreguntaAlSalir` no guarda con un diálogo abierto: aquí sí, con las reglas de su botón (no si está apagado o
 * guardando). Siempre se detiene el «Guardar como» del navegador. `elements` trae el botón aunque esté fuera del
 * formulario (`form="estudio-hoja"`). Sin navegador: se prueba.
 */
export function guardarConTeclas(e: Tecla, form: Formulario): void {
  if (!isSaveShortcut(e, false)) return;
  e.preventDefault();
  const boton = botonGuardarDe(form);
  if (boton && botonGuarda(boton)) form.requestSubmit(boton as HTMLElement);
}
