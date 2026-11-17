import { safeNext } from '@/lib/safe-next';
import { SignInForm } from './sign-in-form';

export default async function EntrarPage({
  searchParams,
}: {
  searchParams: Promise<{ volver?: string; listo?: string }>;
}) {
  const { volver, listo } = await searchParams;
  const next = safeNext(volver);
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-6 py-12">
      <p className="mb-2 text-sm uppercase tracking-[0.2em] text-muted-foreground">LÜMA Pilates</p>
      <h1 className="mb-8 font-heading text-4xl">Entrar</h1>
      {listo === '1' && (
        <p className="mb-6 rounded-xl bg-secondary px-4 py-3">
          Listo, tu contraseña quedó guardada. Ya puedes entrar.
        </p>
      )}
      <SignInForm next={next} />
    </main>
  );
}
