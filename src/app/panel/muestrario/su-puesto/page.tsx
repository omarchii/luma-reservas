import { puertaDelMuestrario } from '../datos';
import { MuestraSuPuesto } from './muestra';

/** `n`: cuántos puestos hay; `hoy`: la clave del suyo; `falla`: qué pasa al guardar. */
export default async function Page({ searchParams }: { searchParams: Promise<{ n?: string; hoy?: string; falla?: string }> }) {
  await puertaDelMuestrario();
  const { n, hoy, falla } = await searchParams;
  return <MuestraSuPuesto cuantos={Math.min(8, Math.max(1, Number(n ?? '5') || 5))} hoy={hoy ?? 'recepcion'} falla={falla ?? null} />;
}
