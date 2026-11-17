export function AuthLayout({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-6 py-12">
      <p className="mb-2 text-sm uppercase tracking-[0.2em] text-muted-foreground">LÜMA Pilates</p>
      <h1 className="mb-8 font-heading text-4xl">{title}</h1>
      {children}
    </main>
  );
}
