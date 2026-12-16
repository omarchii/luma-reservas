import { AnchoPagina } from '@/components/kit/ancho-pagina';
import { Forma } from '@/components/panel/forma';

export default function CargandoClases() {
  return (
    <AnchoPagina aria-busy="true" className="cargando-tarde flex flex-col gap-4">
      <p className="text-[13px] text-muted-foreground">Cargando las clases…</p>
      {/* El dibujo (`libre-d.js:361`): tres huesos de 56 de alto, 10 entre uno y otro (`Forma` pinta `renglones` huesos). */}
      <Forma alto={56} renglones={3} />
    </AnchoPagina>
  );
}
