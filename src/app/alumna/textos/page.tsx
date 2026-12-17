import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { Marca } from '@/components/alumna/marca';
import { db } from '@/db';
import { loadStudioContact, whatsappLink, type StudioContact } from '@/lib/alumna/contacto';
import { topicMessage } from '@/lib/alumna/escribenos';
import { errorSummary } from '@/lib/alumna/safe-log';
import { getAlumna } from '@/lib/alumna/session';
import { destinoTrasTextos, entrarDesdeTextos } from '@/lib/alumna/textos-ruta';
import { TextosVista } from './textos-vista';

export const metadata: Metadata = { title: 'Cambiamos nuestros textos' };

const SIN_CONTACTO: StudioContact = { telefono: null, whatsapp: null, correo: null, ciudad: null, donde: null, horario: [] };

/** «Escríbenos»: el WhatsApp del estudio con el saludo ya escrito; si no hay, su correo; si no, su teléfono. */
function ligaEscribenos(c: StudioContact, nombreCompleto: string): string | null {
  if (c.whatsapp) return whatsappLink(c.whatsapp.digits, topicMessage('otra', { fullName: nombreCompleto, paquete: null, clase: null, now: new Date() }));
  if (c.correo) return `mailto:${c.correo}`;
  return c.telefono?.url ?? null;
}

/**
 * «Aceptar los textos» (spec 10, `textos6`). Va **fuera de `(app)`**: el armazón la desviaría a sí misma. La alcanza el
 * desvío de la app (`rutaATextos`) y `requireAlumna`. Sin sesión, a Entrar; sin nada pendiente, de regreso a donde iba
 * (`?volver=`, solo rutas de la app y nunca /textos: sin bucle). El contacto se lee aquí (si falla, sin «Escríbenos»).
 */
export default async function TextosPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { volver } = await searchParams;
  const destino = destinoTrasTextos(volver);
  const alumna = await getAlumna();
  // Sin sesión, a Entrar con a dónde iba; si aún falta aceptar, el armazón la vuelve a traer aquí.
  if (!alumna || alumna.firstTime) redirect(entrarDesdeTextos(volver));
  if (!alumna.textosPendientes) redirect(destino);
  const contacto = await loadStudioContact(db).catch((err: unknown) => {
    console.error('[alumna] /textos sin contacto del estudio:', errorSummary(err));
    return SIN_CONTACTO;
  });
  return (
    <div className="flex min-h-(--a-alto) flex-col bg-background">
      {/* Solo la marca (`.d-cab`, libre-d.css:28): 72 de alto; en computadora, 28 arriba y 40 a los lados (p6-linea.css:199).
          En tableta (600 a 1023), la cabecera y el contenido en una columna de 560 al centro (bloque 14, C1). */}
      <header className="flex min-h-[72px] items-center px-5 pt-[env(safe-area-inset-top)] min-[600px]:max-lg:mx-auto min-[600px]:max-lg:w-full min-[600px]:max-lg:max-w-[560px] lg:px-10 lg:pt-7">
        <Marca />
      </header>
      {/* `.d-cu` con 40 abajo (p6-linea.css:198); en tableta, 4 % del alto de aire arriba. */}
      <main className="flex-1 px-5 pt-1 pb-10 min-[600px]:max-lg:mx-auto min-[600px]:max-lg:w-full min-[600px]:max-lg:max-w-[560px] min-[600px]:max-lg:pt-[4vh]">
        <TextosVista nombre={alumna.name} volver={destino} contacto={contacto} escribenos={ligaEscribenos(contacto, `${alumna.name} ${alumna.lastName}`.trim())} />
      </main>
    </div>
  );
}
