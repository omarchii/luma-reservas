import { redirect } from 'next/navigation';
import { puertaDelMuestrario } from '../datos';

/**
 * «¿Sacar de uso el reformer 4?» en el muestrario: se ve en la pantalla de Reformers (`?muestra=`), con su armazón y sus
 * migas. `estado`: con qué se abre la hoja (a, b, bm, bs, c, d, h2, una-*, ili-*); `contesta`: qué pasa al confirmar.
 */
export default async function Page({ searchParams }: { searchParams: Promise<{ estado?: string; contesta?: string }> }) {
  await puertaDelMuestrario();
  const { estado, contesta } = await searchParams;
  const q = new URLSearchParams({ muestra: estado ?? 'a', ...(contesta ? { contesta } : {}) });
  redirect(`/panel/ajustes/reformers?${q}`);
}
