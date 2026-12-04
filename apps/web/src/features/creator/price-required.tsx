import { Link } from 'react-router';
import { Notice } from '../../components/ui/Notice';

/** Error 400 PRICE_REQUIRED, explicado y con el camino para resolverlo. */
export function PriceRequiredNotice() {
  return (
    <Notice tone="error">
      Esta foto es de pago pero no tiene precio: su evento no tiene precio por foto. Poné un precio
      propio o asignale un precio al evento en <Link to="/creador?seccion=eventos">Eventos</Link>.
    </Notice>
  );
}
