import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { InstalarVista } from '@/components/alumna/instalar/instalar-vista';
import { Marca } from '@/components/alumna/marca';
import { alumnaHost, alumnaOrigin } from '@/lib/alumna/host';
import { instalarCaso } from '@/lib/alumna/instalar';
import { qrSvg } from '@/lib/alumna/qr';

export const metadata: Metadata = { title: 'Pon LÜMA en tu inicio' };

/**
 * `/instalar` (pantalla E del 2f): abre sin cuenta y sin menú, con o sin sesión. Va fuera de `(app)`, como Entrar. El QR
 * de Tu cuenta en computadora lleva aquí, y la dirección es la misma (`alumnaOrigin`).
 */
export default async function InstalarPage() {
  const ua = (await headers()).get('user-agent') ?? '';
  const host = alumnaHost();
  const liga = `${alumnaOrigin()}/instalar`;
  return (
    <div className="group flex min-h-(--a-alto) flex-col bg-background">
      {/* Solo la marca (`.cab` del dibujo): 72 px de alto en celular (20 px arriba y abajo, como `min-height:72px` con la marca de 32) y 80 en computadora. En iPad (el contenido lleva `data-ipad`), alineada con él a 128 de la orilla (`l-ipa-768`). */}
      <header className="mx-auto flex w-full max-w-[1280px] items-center px-5 pt-[calc(env(safe-area-inset-top)+20px)] pb-5 lg:min-h-20 lg:px-20 lg:py-4 min-[600px]:max-lg:group-has-[[data-ipad]]:max-w-[512px] min-[600px]:max-lg:group-has-[[data-ipad]]:px-0">
        <Marca />
      </header>
      <InstalarVista inicial={instalarCaso(ua, false)} liga={liga} host={host} qr={qrSvg(liga, `Código QR que abre ${host}/instalar`)} />
    </div>
  );
}
