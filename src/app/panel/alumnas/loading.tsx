import { FormaDeLista } from './forma-lista';

/**
 * Al entrar a Alumnas, mientras llega la lista (`p.lista.que=carga`, p2-linea.js:80): el título, con «El estudio» (aún no
 * se sabe cuántas hay), y cinco renglones con su forma. Sin texto a la vista: «Cargando a las alumnas» va para el lector.
 */
export default function CargandoAlumnas() {
  return (
    <section aria-label="Alumnas" className="flex min-w-0 flex-col gap-4 lg:gap-6">
      <header>
        <p className="text-[0.75rem] leading-normal font-semibold tracking-[.2em] text-muted-ink uppercase">El estudio</p>
        <h1 className="mt-1 font-heading text-[2.5rem] leading-[1.1] font-normal tracking-[-.025em]">Alumnas</h1>
      </header>
      <FormaDeLista />
    </section>
  );
}
