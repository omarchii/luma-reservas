import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { CabezaDeClases } from '@/app/panel/reportes/clases/clases-vista';
import { EsperaDePeriodo, LoDelPeriodo, useEsperaDePeriodo, type FaseDeEspera } from '@/components/panel/reportes/espera';
import { periodoDe, type Periodo } from '@/lib/reportes/periodo-fechas';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }), useSearchParams: () => new URLSearchParams() }));

/* La señal al escoger un periodo (ELECCIONES-REP §5): cada momento de la espera, pintado. Lo que pasa con el servidor, en tests/e2e/reportes.spec.ts. */

const HOY = '2027-03-12';
const mes = (dia: string) => periodoDe({ tipo: 'mes', dia }, HOY)!;
const [MARZO, FEBRERO] = [mes(HOY), mes('2027-02-01')];

function Lee() {
  const { pedido, fase } = useEsperaDePeriodo();
  return <i>{pedido ? `${pedido.desde} ${fase}` : 'quieta'}</i>;
}
function pinta(fase?: FaseDeEspera, pedido: Periodo = FEBRERO) {
  const html = renderToStaticMarkup(
    <EsperaDePeriodo parte="clases" periodo={MARZO} hoy={HOY} inicial={fase && { periodo: pedido, fase }}>
      <CabezaDeClases periodo={MARZO} hoy={HOY} meses={['2027-02-01']} />
      <LoDelPeriodo>
        <Lee />
      </LoDelPeriodo>
    </EsperaDePeriodo>,
  );
  const boton = html.match(/<button.*?<\/button>/)![0];
  return { html, boton, dice: boton.replace(/<[^>]+>/g, ''), estados: [...html.matchAll(/<p[^>]*role="status"[^>]*>(.*?)<\/p>/g)].map((m) => m[1].replace(/<[^>]+>/g, '')) };
}

describe('la señal al escoger un periodo', () => {
  it('sin esperar: el periodo que se ve, con su calendario y nada ocupado', () => {
    const { html, boton, dice, estados } = pinta();
    expect(dice).toBe('Este mes');
    expect(boton).toContain('lucide-calendar-days');
    expect(html).not.toContain('aria-busy');
    expect(html).not.toContain('se-atenua');
    expect(estados).toEqual(['']);
    expect(html).toContain('<i>quieta</i>');
  });
  it('recién escogido: el botón ya dice el pedido y lo demás se ve igual', () => {
    const { html, boton, dice, estados } = pinta('recien');
    expect(dice).toBe('Febrero');
    expect(boton).toContain('aria-busy="true"');
    expect(html.match(/aria-busy="true"/g)).toHaveLength(2); // el botón y lo del periodo
    expect(boton).toContain('lucide-calendar-days');
    expect(html).not.toContain('se-atenua');
    expect(html).toContain('Del 1 al 12 de marzo, hasta hoy');
    expect(estados).toEqual(['']);
  });
  it('pasados 300 ms: la rueda en lugar del calendario, y el renglón y lo de abajo atenuados', () => {
    const { html, boton, estados } = pinta('tarde');
    expect(boton).toContain('animate-spin');
    expect(boton).not.toContain('lucide-calendar-days');
    expect(boton).not.toContain('disabled');
    expect(html.match(/se-atenua/g)).toHaveLength(2);
    expect(html).toMatch(/<p class="[^"]*se-atenua[^"]*">Del 1 al 12 de marzo, hasta hoy<\/p>/);
    expect(estados).toEqual(['Cargando…']);
  });
  it('pasados 10 s: «Está tardando…» en el lugar del renglón, que no cede su espacio; al lector se lo dice una vez la región de siempre', () => {
    const { html, estados } = pinta('mucho');
    expect(estados).toEqual(['Está tardando…']);
    expect(html).toMatch(/<p aria-hidden="true" data-antes=/); // el que se ve, no se lee otra vez
    expect(html).toContain('lucide-clock');
    expect(html).toContain('data-antes="Del 1 al 12 de marzo, hasta hoy"');
    expect(html.match(/se-atenua/g)).toHaveLength(1);
  });
  it('la espera se lee desde cualquier pieza de adentro: ahí la leerá «Bajar a Excel»', () => {
    expect(pinta('recien').html).toContain('<i>2027-02-01 recien</i>');
    expect(pinta('tarde').html).toContain('<i>2027-02-01 tarde</i>');
  });
});
