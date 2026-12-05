/** Una frase por renglón, como el dibujo (`dosR`): «Faltan menos de 6 horas.» / «Ya no se puede…». */
export function Renglones({ texto }: { texto: string }) {
  const partes = texto.split('. ');
  return partes.map((p, i) => (
    <span key={p} className="block">
      {i < partes.length - 1 ? `${p}. ` : p}
    </span>
  ));
}
