'use client';

import { Users } from 'lucide-react';
import { PasosAlta } from '@/components/panel/alumnas/pasos-alta';
import { HojaD33 } from '@/components/panel/hoja-d33';
import { useDesktop } from '@/lib/use-desktop';
import { useContextoDeAlumnas, type PropsDeHoja } from './contexto';

/**
 * «Alumna nueva» desde la lista (bloque 2, `nueva-cel` y `nueva-pc`; spec 7). Cada apertura nace en blanco (`vez`, tarea 5);
 * `altaId` y `ventaId` son nuevos salvo que un alta anterior para el mismo celular quedara en duda (`pendientes.ts`, B1). Al
 * crearla, o con «Abrir su ficha» del correo de otra, cierra y abre su ficha con `abrirFicha` (el filtro y la búsqueda se
 * quedan; M13). Alta solo en celular y en el primer paso, como el dibujo (`b1-alta`, p2-linea.js:306).
 */
export function HojaAlta({ open, onOpenChange }: PropsDeHoja<'alta'>) {
  const { abrirFicha } = useContextoDeAlumnas();
  const escritorio = useDesktop();
  const aSuFicha = (id: string) => {
    onOpenChange(false);
    abrirFicha(id);
  };
  return (
    <HojaD33 open={open} onOpenChange={onOpenChange} icono={<Users />} titulo="Alumna nueva" alta={escritorio !== true} sinCerrar botones={null}>
      <PasosAlta cerrar={() => onOpenChange(false)} alAbrirFicha={aSuFicha} alCrear={(a) => aSuFicha(a.id)} />
    </HojaD33>
  );
}
