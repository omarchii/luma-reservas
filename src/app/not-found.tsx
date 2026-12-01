import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = { title: 'No encontramos esa página · LÜMA Pilates' };

/** Para las dos direcciones: en el panel «/» lleva al panel y en la app de las alumnas, al horario. */
export default function NotFound() {
  return (
    <main className="grid min-h-dvh place-items-center px-6 py-16 text-center">
      <div className="max-w-sm">
        <h1 className="text-4xl">
          No encontramos esa <em className="hl">página.</em>
        </h1>
        <p className="mt-3 text-[17px] text-muted-foreground">Puede que la dirección esté mal escrita o que ya no exista.</p>
        <Link
          href="/"
          className="mt-7 inline-flex min-h-12 items-center justify-center rounded-full bg-em px-7 text-base font-medium text-surface outline-none focus-visible:ring-2 focus-visible:ring-em focus-visible:ring-offset-2 focus-visible:ring-offset-background"
        >
          Ir al inicio
        </Link>
      </div>
    </main>
  );
}
