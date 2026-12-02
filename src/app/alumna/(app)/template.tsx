/**
 * Cada página de la app entra subiendo cuando se cambia de página en computadora (punto 17 de la cuarta vuelta); en
 * celular, nada. La animación (`.a-pagina`, alumna.css) no deja `transform` al terminar, para que lo `fixed` de dentro
 * siga midiéndose contra la pantalla.
 */
export default function Template({ children }: { children: React.ReactNode }) {
  return <div className="a-pagina">{children}</div>;
}
