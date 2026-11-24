import { router } from 'expo-router';
import { Text } from 'react-native';

import { useConnection } from '../agenda/context';
import { formatPrice } from '../catalog/services';
import { useCatalog } from '../catalog/useCatalog';
import { ConnectionProblem, Heading, Loading, Message, Row, Screen, styles } from '../ui/Kit';

export default function Services() {
  const { origin } = useConnection();
  const { items, busy, error, refresh } = useCatalog(origin);
  return <Screen>
    <Heading tag="CATÁLOGO" title="Servicios y precios">Elegí un servicio para empezar tu reserva.</Heading>
    {!origin && <ConnectionProblem />}
    {origin && !items && !error && <Loading title="Cargando servicios…" />}
    {error && <Message tone="issue" title={error.title} onRetry={() => void refresh()}>{error.detail}</Message>}
    {!busy && items?.length === 0 && <Message title="No hay servicios activos" onRetry={() => void refresh()} />}
    {items?.map((item) => <Row key={item.idServicio} title={item.nombre}
      detail={`${formatPrice(item.precioActual)} UYU · ${item.duracionMinutos} min`} icon="scissors"
      onPress={() => router.navigate({ pathname: '/reservar', params: { turno: '', servicio: String(item.idServicio) } })} />)}
    {!!items?.length && <Text style={styles.copy}>El precio se confirma antes de reservar.</Text>}
  </Screen>;
}
