import 'server-only';
import path from 'node:path';
import { Document, Font, Page, StyleSheet, Text, View, renderToBuffer } from '@react-pdf/renderer';
import { conCentavos, horaDelRecibo } from '@/components/alumna/recibos/formato';
import { PDF_RECIBO, RECIBO } from '@/lib/alumna/compra-textos';
import type { ReciboSnapshot } from '@/lib/dinero/recibo-esquema';
import { diaDeMes } from '@/lib/fechas-es';

/*
 * P4 · El PDF del recibo (T6; dibujo `p-pdf`, spec 3b §8). Una hoja carta en blanco y carbón, sin tierra, hecha en el
 * momento con lo que guardó el recibo ese día: no lee la base ni la sesión (cada ruta carga sus datos y revisa su permiso;
 * la comparte el panel, R13). Dice solo lo que dicen las filas guardadas; lo que el recibo no guardó no sale.
 *
 * Medidas de `mas-3e-p.css` (`.gp-pdf`) y, lo devuelto, de `mas-3e-u.css` (`.gu-pd`): el dibujo es la hoja carta a 96 por pulgada (816 × 1056) y el PDF va en puntos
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
  // Los importes con números de ancho fijo (`tabular-nums` del navegador: la función `tnum` de Outfit).
  colImporte: { width: px(220), textAlign: 'right', fontFeatureSettings: ['tnum'] },
  // `.gp-pd-p`: «Forma de pago» encima, 15.
  pago: letra(15, 1.5),
  // `.gu-pd` (DIBUJO-u): lo devuelto. Etiqueta, 10 de aire y una tabla con las letras y líneas de la del recibo; renglones con
  // 10 arriba y abajo (no 14, para que quepan dos y un código en la hoja). Columnas de 130, 190, lo que queda y 150, con 16
  // entre ellas; sin la forma, la fecha toma lo que queda.
  devuelto: { flexDirection: 'column', gap: px(10) },
  dTd: { ...letra(15, 1.5, OUTFIT, 10, 10), borderBottomWidth: px(1), borderBottomColor: LINEA_SUAVE },
  dPie: letra(15, 1.5, OUTFIT, 14, 14),
  dPieEtiqueta: { ...etiqueta, ...letra(11, 1.5, OUTFIT, 14, 14) },
  // Un paso más chico (18) que el total pagado (24), que sigue mandando.
  dTotal: { fontFamily: 'Young Serif', fontWeight: 400, ...letra(18, 1.5, YOUNG, 14, 14) },
  dFolio: { width: px(130), paddingRight: px(16) },
  dFecha: { width: px(190), paddingRight: px(16) },
  dResto: { flexGrow: 1, flexBasis: 0, paddingRight: px(16) },
  dImporte: { width: px(150), textAlign: 'right', fontFeatureSettings: ['tnum'] },
  // `.gp-pd-pie`: abajo del todo, tras una línea; 12.5 con 1.6 en gris, 12 entre párrafos.
  pie: { marginTop: 'auto', paddingTop: px(20), borderTopWidth: px(1), borderTopColor: LINEA, flexDirection: 'column', gap: px(12), color: GRIS },
  pieTexto: letra(12.5, 1.6),
  pieNombre: { ...letra(12.5, 1.6), color: CARBON, fontWeight: 600 },
});

/** "2026-11-30" → «30 de noviembre de 2026» (día de Cancún). */
const fechaLargaConAno = (fecha: string) => `${diaDeMes(fecha)} de ${fecha.slice(0, 4)}`;

/**
 * Lo devuelto (DIBUJO-u), con lo que guardó cada comprobante «D-»: folio, día, forma e importe, en positivo. El recibo de
 * arriba no cambia: el total pagado no se tacha ni se resta. La forma sale de la misma función que «Regresó a» del recibo en
 * pantalla; la que no se sabe va vacía y, si no se sabe de ninguna, su columna no sale.
 */
function Devuelto({ devoluciones }: { devoluciones: ReciboSnapshot[] }) {
  const T = PDF_RECIBO.devoluciones;
  const formas = devoluciones.map((d) => RECIBO.forma(d.pagos));
  const conForma = formas.some((f) => f !== null);
  const cFecha = conForma ? s.dFecha : s.dResto;
  const suma = devoluciones.reduce((x, d) => x + d.totalCents, 0);
  return (
    <View style={s.devuelto}>
      <Text style={s.etiqueta}>{T.titulo(devoluciones.length)}</Text>
      <View>
        <View style={s.fila} wrap={false}>
          <Text style={[s.th, s.dFolio]}>{T.folio}</Text>
          <Text style={[s.th, cFecha]}>{T.fecha}</Text>
          {conForma ? <Text style={[s.th, s.dResto]}>{T.forma}</Text> : null}
          <Text style={[s.th, s.dImporte]}>{T.importe}</Text>
        </View>
        {devoluciones.map((d, i) => (
          <View key={d.folio} style={s.fila} wrap={false}>
            <Text style={[s.dTd, s.dFolio]}>{d.folio}</Text>
            <Text style={[s.dTd, cFecha]}>{fechaLargaConAno(d.fecha)}</Text>
            {conForma ? <Text style={[s.dTd, s.dResto]}>{formas[i] ?? ''}</Text> : null}
            <Text style={[s.dTd, s.dImporte]}>{conCentavos(d.totalCents)}</Text>
          </View>
        ))}
        {devoluciones.length > 1 ? (
          <View style={s.filaTotal} wrap={false}>
            <Text style={[s.dPie, s.dFolio]} />
            {conForma ? <Text style={[s.dPie, s.dFecha]} /> : null}
            <Text style={[s.dPieEtiqueta, s.dResto]}>{T.total}</Text>
            <Text style={[s.dTotal, s.dImporte]}>{`${conCentavos(suma)} ${RECIBO.renglones.moneda}`}</Text>
          </View>
        ) : null}
      </View>
    </View>
  );
}

/** Lo que el recibo no guarda y el dibujo sí dice (R16): la hora, cuántas clases y el contacto del estudio del pie. */
type Extras = {
  /** La hora del cobro (o, sin ella, la de emisión): «, 9:12 AM» tras el día, solo si cae en el día del recibo. */
  emitido?: Date | null;
  /** Las clases del primer renglón de la venta (`sale_line.classes`): «Paquete de 12 clases»; con una o null, el nombre guardado. */
  clases?: number | null;
  /** El pie: «WhatsApp +52 998 123 4567 · lumapilates.mx». Sin ninguno, no sale. */
  contacto?: { whatsapp: string | null; web: string | null };
};

function ReciboPdf({ snapshot, vigenciaDias, devoluciones, emitido, clases, contacto }: { snapshot: ReciboSnapshot; vigenciaDias: number | null; devoluciones: ReciboSnapshot[] } & Extras) {
  const [cConcepto, cVigencia, cImporte] = PDF_RECIBO.columnas;
  // Cómo pagó, con la misma función que la pantalla y el correo (R17): con más de una forma, no sale.
  const pago = RECIBO.forma(snapshot.pagos);
  const { estudio } = snapshot;
  const fiscal = [estudio.razonSocial, estudio.rfc].filter(Boolean).join(' · ');
  // La hora va solo si cae en el día que guardó el recibo (una hora de otro día no se escribe: solo el día).
  const hora = horaDelRecibo(snapshot.fecha, emitido);
  const concepto = PDF_RECIBO.concepto(clases ?? null);
  const pieContacto = [contacto?.whatsapp ? PDF_RECIBO.whatsapp(contacto.whatsapp) : null, contacto?.web || null].filter(Boolean).join(' · ');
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
            <Text style={s.gris}>{hora ? `${fechaLargaConAno(snapshot.fecha)}, ${hora}` : fechaLargaConAno(snapshot.fecha)}</Text>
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
              {/* «Paquete de 12 clases» en el primer renglón (las clases son las de su `sale_line`); si no, el nombre guardado. */}
              <Text style={[s.td, s.colConcepto]}>{i === 0 && concepto ? concepto : r.nombre}</Text>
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

        {devoluciones.length ? <Devuelto devoluciones={devoluciones} /> : null}

        {/* El pie va entero: con más devoluciones de las que caben en la hoja (sin dibujo), pasa completo a la siguiente. */}
        <View style={s.pie} wrap={false}>
          <View>
            <Text style={s.pieNombre}>{estudio.nombre}</Text>
            {fiscal ? <Text style={s.pieTexto}>{fiscal}</Text> : null}
            {estudio.direccion ? <Text style={s.pieTexto}>{estudio.direccion}</Text> : null}
            {pieContacto ? <Text style={s.pieTexto}>{pieContacto}</Text> : null}
          </View>
          <Text style={s.pieTexto}>{PDF_RECIBO.noEsFactura}</Text>
        </View>
      </Page>
    </Document>
  );
}

/**
 * El PDF de un recibo de pago, para «Descargar» (alumna) y para el panel (R13: esta firma no cambia sin avisar a la sesión
 * «Compra del panel»; R16 le sumó `emitido`, `clases` y `contacto`, opcionales: quien llama sin ellos sigue igual, con solo
 * el día, el nombre guardado y sin el contacto del pie). `devoluciones`: las vigentes, bajo «Forma de pago» (DIBUJO-u).
 * `reemplazaA` llega para que la firma sea la acordada, pero el dibujo no tiene lugar para ella: no se pinta hasta que lo
 * haya. El correo de la alumna nunca sale: el recibo no lo guarda (spec 3b §8).
 */
export async function armarReciboPdf(
  d: { snapshot: ReciboSnapshot; vigenciaDias: number | null; devoluciones: ReciboSnapshot[]; reemplazaA: string | null } & Extras,
): Promise<Buffer> {
  return renderToBuffer(<ReciboPdf snapshot={d.snapshot} vigenciaDias={d.vigenciaDias} devoluciones={d.devoluciones} emitido={d.emitido} clases={d.clases} contacto={d.contacto} />);
}
