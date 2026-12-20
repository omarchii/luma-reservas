import path from 'node:path';
import { Document, Font, Page, StyleSheet, Text, View, renderToBuffer } from '@react-pdf/renderer';
import { conCentavos } from '@/components/alumna/recibos/formato';
import { PDF_RECIBO, RECIBO } from '@/lib/alumna/compra-textos';
import type { ReciboSnapshot } from '@/lib/dinero/recibo-esquema';
import { diaDeMes } from '@/lib/fechas-es';

/*
 * P4 · El PDF del recibo (T6; dibujo `p-pdf`, spec 3b §8). Una hoja carta en blanco y carbón, sin tierra, hecha en el
 * momento con lo que guardó el recibo ese día: no lee la base ni la sesión (cada ruta carga sus datos y revisa su permiso;
 * la comparte el panel, R13). Dice solo lo que dicen las filas guardadas; lo que el recibo no guardó no sale.
 *
 * Medidas de `mas-3e-p.css` (`.gp-pdf`): el dibujo es la hoja carta a 96 por pulgada (816 × 1056) y el PDF va en puntos
 * (612 × 792), así que cada medida del dibujo se multiplica por 0.75 (`px`).
 */

const FUENTES = path.join(process.cwd(), 'src', 'lib', 'compra', 'fuentes');
Font.register({ family: 'Young Serif', src: path.join(FUENTES, 'YoungSerif-400.ttf'), fontWeight: 400 });
Font.register({
  family: 'Outfit',
  fonts: [400, 500, 600].map((fontWeight) => ({ src: path.join(FUENTES, `Outfit-${fontWeight}.ttf`), fontWeight })),
});
// Sin partir palabras con guion: el dibujo no corta ninguna.
Font.registerHyphenationCallback((palabra) => [palabra]);

/** Un valor del dibujo (px a 96 por pulgada) en puntos. */
const px = (n: number) => n * 0.75;

const CARBON = '#2c2c2c';
const GRIS = '#6b625b';
/** rgba(44,44,44,.25) y rgba(44,44,44,.12) sobre blanco. */
const LINEA = '#cacaca';
const LINEA_SUAVE = '#e6e6e6';

/*
 * La altura de renglón como en el navegador. El PDF pone todo el aire del renglón debajo de la letra (la base va a la altura
 * de la letra desde arriba) y el navegador lo reparte mitad arriba y mitad abajo; sin esto, cada texto queda unos puntos más
 * arriba o más abajo que en el dibujo. `N` es la altura propia de la letra (ascendente menos descendente, `hhea`): Outfit
 * 1.26 y Young Serif 1.412. Pensado para textos de un renglón, que son todos los de esta hoja.
 */
const OUTFIT = 1.26;
const YOUNG = 1.412;
function letra(fs: number, alto: number, N = OUTFIT, arriba = 0, abajo = 0) {
  const medio = ((alto - N) / 2) * fs;
  // Más alto que la letra: el aire de arriba es relleno. Más bajo (la marca, a 1): la letra se sale del renglón por los dos lados.
  return alto >= N
    ? { fontSize: px(fs), lineHeight: (alto + N) / 2, paddingTop: px(arriba + medio), paddingBottom: px(abajo) }
    : { fontSize: px(fs), lineHeight: N, marginTop: px(medio), marginBottom: px(medio), paddingTop: px(arriba), paddingBottom: px(abajo) };
}

/** `.gp-pd-et`: 11, 600, .14em, en mayúsculas y gris. */
const etiqueta = { ...letra(11, 1.5), fontWeight: 600, letterSpacing: px(11 * 0.14), textTransform: 'uppercase', color: GRIS } as const;

const s = StyleSheet.create({
  // `.gp-pliego`: 72 de margen, columna con 36 entre piezas; letra de 14 con 1.5.
  hoja: { padding: px(72), backgroundColor: '#ffffff', fontFamily: 'Outfit', fontSize: px(14), color: CARBON, flexDirection: 'column', gap: px(36) },
  texto: letra(14, 1.5),
  // `.gp-pd-c`: la marca a la izquierda y el folio a la derecha, 28 de aire y una línea de carbón.
  cabeza: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', paddingBottom: px(28), borderBottomWidth: px(1), borderBottomColor: CARBON },
  marca: { fontFamily: 'Young Serif', ...letra(40, 1, YOUNG) },
  sub: { ...letra(13, 1.5), marginTop: px(6), color: GRIS },
  folioCaja: { flexDirection: 'column', gap: px(2), alignItems: 'flex-end', textAlign: 'right' },
  etiqueta,
  folio: { ...letra(20, 1.3), fontWeight: 500 },
  gris: { ...letra(14, 1.5), color: GRIS },
  quien: { flexDirection: 'column', gap: px(2) },
  nombre: { ...letra(17, 1.5), fontWeight: 500 },
  // `.gp-pd-t`: encabezado de 11 con 8 abajo y su línea; renglones de 15 con 14 arriba y abajo.
  fila: { flexDirection: 'row' },
  // Las celdas de una tabla van al centro de su renglón (`vertical-align: middle`): «Total» queda a media altura del total.
  filaTotal: { flexDirection: 'row', alignItems: 'center' },
  th: { ...etiqueta, ...letra(11, 1.5, OUTFIT, 0, 8), borderBottomWidth: px(1), borderBottomColor: LINEA },
  td: { ...letra(15, 1.5, OUTFIT, 14, 14), borderBottomWidth: px(1), borderBottomColor: LINEA_SUAVE },
  // `tfoot td`: 18 arriba y 14 abajo, sin línea; «Total» en etiqueta y el total en Young Serif de 24.
  pieTabla: letra(15, 1.5, OUTFIT, 18, 14),
  pieEtiqueta: { ...etiqueta, ...letra(11, 1.5, OUTFIT, 18, 14) },
  total: { fontFamily: 'Young Serif', fontWeight: 400, ...letra(24, 1.5, YOUNG, 18, 14) },
  colConcepto: { width: px(230) },
  colVigencia: { flexGrow: 1, flexBasis: 0 },
  colImporte: { width: px(220), textAlign: 'right' },
  // `.gp-pd-p`: «Forma de pago» encima, 15.
  pago: letra(15, 1.5),
  // `.gp-pd-pie`: abajo del todo, tras una línea; 12.5 con 1.6 en gris, 12 entre párrafos.
  pie: { marginTop: 'auto', paddingTop: px(20), borderTopWidth: px(1), borderTopColor: LINEA, flexDirection: 'column', gap: px(12), color: GRIS },
  pieTexto: letra(12.5, 1.6),
  pieNombre: { ...letra(12.5, 1.6), color: CARBON, fontWeight: 600 },
});

/** "2026-11-30" → «30 de noviembre de 2026». El recibo guarda solo el día (Cancún). */
const fechaLargaConAno = (fecha: string) => `${diaDeMes(fecha)} de ${fecha.slice(0, 4)}`;

/** «Tarjeta terminada en 4242» si el recibo guardó sus últimos 4 (nunca el número). Otras formas no tienen texto en el dibujo. */
function formaDePago(snapshot: ReciboSnapshot): string | null {
  const tarjeta = snapshot.pagos.find((p) => p.ultimos4);
  return tarjeta?.ultimos4 ? RECIBO.tarjeta(tarjeta.ultimos4) : null;
}

function ReciboPdf({ snapshot, vigenciaDias }: { snapshot: ReciboSnapshot; vigenciaDias: number | null }) {
  const [cConcepto, cVigencia, cImporte] = PDF_RECIBO.columnas;
  const pago = formaDePago(snapshot);
  const { estudio } = snapshot;
  const fiscal = [estudio.razonSocial, estudio.rfc].filter(Boolean).join(' · ');
  return (
    <Document title={`${PDF_RECIBO.recibo} ${snapshot.folio}`} author={estudio.nombre} language="es-MX">
      <Page size="LETTER" style={s.hoja}>
        <View style={s.cabeza}>
          <View>
            <Text style={s.marca}>LÜMA</Text>
            <Text style={s.sub}>{PDF_RECIBO.marca}</Text>
          </View>
          <View style={s.folioCaja}>
            <Text style={s.etiqueta}>{PDF_RECIBO.recibo}</Text>
            <Text style={s.folio}>{snapshot.folio}</Text>
            <Text style={s.gris}>{fechaLargaConAno(snapshot.fecha)}</Text>
          </View>
        </View>

        <View style={s.quien}>
          <Text style={s.etiqueta}>{PDF_RECIBO.recibimos}</Text>
          <Text style={s.nombre}>{snapshot.cliente}</Text>
        </View>

        <View>
          <View style={s.fila}>
            <Text style={[s.th, s.colConcepto]}>{cConcepto}</Text>
            <Text style={[s.th, s.colVigencia]}>{cVigencia}</Text>
            <Text style={[s.th, s.colImporte]}>{cImporte}</Text>
          </View>
          {snapshot.renglones.map((r, i) => (
            <View key={i} style={s.fila} wrap={false}>
              <Text style={[s.td, s.colConcepto]}>{r.nombre}</Text>
              {/* La vigencia guardada es la del primer renglón de la venta (`sale_line` por posición). */}
              <Text style={[s.td, s.colVigencia]}>{i === 0 && vigenciaDias !== null ? RECIBO.vigencia(vigenciaDias) : ''}</Text>
              <Text style={[s.td, s.colImporte]}>{conCentavos(r.totalCents)}</Text>
            </View>
          ))}
          <View style={s.filaTotal} wrap={false}>
            <Text style={[s.pieTabla, s.colConcepto]} />
            <Text style={[s.pieEtiqueta, s.colVigencia]}>{PDF_RECIBO.total}</Text>
            <Text style={[s.total, s.colImporte]}>{`${conCentavos(snapshot.totalCents)} ${RECIBO.renglones.moneda}`}</Text>
          </View>
        </View>

        {pago ? (
          <View>
            <Text style={s.etiqueta}>{PDF_RECIBO.formaDePago}</Text>
            <Text style={s.pago}>{pago}</Text>
          </View>
        ) : null}

        <View style={s.pie}>
          <View>
            <Text style={s.pieNombre}>{estudio.nombre}</Text>
            {fiscal ? <Text style={s.pieTexto}>{fiscal}</Text> : null}
            {estudio.direccion ? <Text style={s.pieTexto}>{estudio.direccion}</Text> : null}
          </View>
          <Text style={s.pieTexto}>{PDF_RECIBO.noEsFactura}</Text>
        </View>
      </Page>
    </Document>
  );
}

/**
 * El PDF de un recibo de pago, para «Descargar» (alumna) y para el panel (R13: esta firma no cambia sin avisar a la sesión
 * «Compra del panel»). `devoluciones` y `reemplazaA` llegan para que la firma sea la acordada, pero el dibujo `p-pdf` no
 * tiene lugar para ellas: no se pintan hasta que lo haya.
 */
export async function armarReciboPdf(d: { snapshot: ReciboSnapshot; vigenciaDias: number | null; devoluciones: ReciboSnapshot[]; reemplazaA: string | null }): Promise<Buffer> {
  return renderToBuffer(<ReciboPdf snapshot={d.snapshot} vigenciaDias={d.vigenciaDias} />);
}
