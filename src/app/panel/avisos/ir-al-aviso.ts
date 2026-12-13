import { blocksNavigation } from '@/components/shell/link-guard';

const CLIC_SIMPLE = { button: 0, metaKey: false, ctrlKey: false, shiftKey: false, altKey: false, defaultPrevented: false };

/**
 * Después de abrir un aviso (`openNotificationAction` ya lo marcó y dice a dónde lleva): si ya se está ahí (misma ruta y
 * búsqueda), no se navega, así la pantalla no se vuelve a montar ni pierde lo escrito; si lleva a otro lado, sale como un
 * enlace del panel, por `pedirSalir` («¿Salir sin guardar?» si hay algo escrito). Sin navegador: se prueba.
 */
export function irAlAviso(href: string, aqui: string, d: { pedirSalir: (salir: () => void) => boolean; ir: (to: string) => void }): void {
  if (!blocksNavigation(CLIC_SIMPLE, { href, target: null, download: false }, aqui)) return;
  const ir = () => d.ir(href);
  if (!d.pedirSalir(ir)) ir();
}
