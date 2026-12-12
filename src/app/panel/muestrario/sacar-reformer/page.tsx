import { PageHead } from '@/components/kit/page-head';
import { puertaDelMuestrario } from '../datos';
import { MuestraSacarReformer } from './muestra';

/** `estado`: con qué se abre la hoja (a, b, bm, bs, c, d, h2, una-*, ili-*); `contesta`: qué pasa al confirmar (un choque, espera, red o un aviso). */
export default async function Page({ searchParams }: { searchParams: Promise<{ estado?: string; contesta?: string }> }) {
  await puertaDelMuestrario();
  const { estado, contesta } = await searchParams;
  return (
    <div className="mx-auto flex w-full max-w-[1280px] flex-col gap-4 lg:gap-6">
      <PageHead eyebrow="Ajustes" eyebrowPhoneOnly title="Los reformers" />
      <MuestraSacarReformer estado={estado ?? 'a'} contesta={contesta ?? null} />
    </div>
  );
}
