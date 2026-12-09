import { aInlineLink } from '@/components/alumna/text-link';
import { PRIVACY_URL, TERMS_URL } from '@/lib/alumna/legal';

/** Lo que el lector de pantalla dice de más en cada liga (A1 del C8); no se ve. */
const OTRA_PESTANA = <span className="sr-only"> (se abre en otra pestaña)</span>;

/** «Al continuar aceptas…», al pie de Entrar. Las ligas abren Términos y privacidad de la app en otra pestaña, sin cuenta. */
export function LegalLine() {
  return (
    <p className="text-sm leading-normal text-(--a-txt2)">
      Al continuar aceptas los{' '}
      <a href={TERMS_URL} target="_blank" rel="noreferrer" className={aInlineLink}>
        Términos
        {OTRA_PESTANA}
      </a>{' '}
      y el{' '}
      <a href={PRIVACY_URL} target="_blank" rel="noreferrer" className={`${aInlineLink} whitespace-nowrap`}>
        Aviso de privacidad
        {OTRA_PESTANA}
      </a>
      .
    </p>
  );
}
