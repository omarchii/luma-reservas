import { diaDeMes } from '@/lib/fechas-es';

/** Una cortesía que todavía no ve: su venta, sus clases y su último día (`expires_on` del paquete). */
export type Regalo = { saleId: string; clases: number; vence: string };

/** Lo que dice la hoja del regalo (`CASO_L` de mas-3e-l.js). `nombre`: el de la hoja para el lector de pantalla, con el número. */
export type TextoRegalo = {
  n: number;
  unidad: 'clase' | 'clases';
  titulo: string;
  nombre: string;
  lead: string;
  /** Con un regalo, cuándo vence; con dos o más, null (va en `filas`). */
  vence: string | null;
  filas: { id: string; que: string; vence: string }[] | null;
};

const venceDe = (clases: number, dia: string) => `${clases === 1 ? 'Vence' : 'Vencen'} el ${diaDeMes(dia)}`;

/** Con dos regalos suma las clases y enseña cuándo vence cada uno (`DIBUJO-l` §4). */
export function textoRegalo(regalos: Regalo[]): TextoRegalo {
  const n = regalos.reduce((s, r) => s + r.clases, 0);
  const una = n === 1;
  return {
    n,
    unidad: una ? 'clase' : 'clases',
    titulo: una ? 'Te regalamos una clase.' : 'Te regalamos clases.',
    nombre: una ? 'Te regalamos una clase' : `Te regalamos ${n} clases`,
    lead: una ? 'Ya está en tu cuenta.' : 'Ya están en tu cuenta.',
    vence: regalos.length === 1 ? venceDe(regalos[0].clases, regalos[0].vence) : null,
    filas:
      regalos.length > 1
        ? regalos.map((r) => ({ id: r.saleId, que: `${r.clases} ${r.clases === 1 ? 'clase' : 'clases'}`, vence: venceDe(r.clases, r.vence) }))
        : null,
  };
}
