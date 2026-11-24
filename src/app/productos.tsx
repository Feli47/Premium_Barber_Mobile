import { useState } from 'react';
import { Text, View } from 'react-native';

import { problemText } from '../agenda/api';
import { useAgenda, useConnection } from '../agenda/context';
import { formatPrice } from '../catalog/services';
import { Action, Card, ConnectionProblem, Heading, Loading, Message, Row, Screen, styles } from '../ui/Kit';

export default function Products() {
  const { origin } = useConnection();
  const { snapshot, busy, issue, refresh } = useAgenda();
  const [detail, setDetail] = useState('');
  const problem = issue || problemText(snapshot?.data.commerceProblem);
  const products = snapshot?.data.products.filter((item) => item.active) ?? [];
  return <Screen>
    <Heading tag="TIENDA" title="Productos">Cuidá tu estilo entre visitas. Los productos se compran en la barbería.</Heading>
    {!origin && <ConnectionProblem />}
    {origin && busy && !snapshot && <Loading title="Cargando productos…" />}
    {problem && <Message title="No pudimos actualizar los productos" tone="issue" onRetry={() => void refresh()}>{problem}</Message>}
    {snapshot && !problem && products.length === 0 && <Message title="No hay productos publicados" />}
    {products.map((item) => <View key={item.id} style={{ gap: 5 }}>
      <Row title={item.name} detail={`${formatPrice(item.price)} UYU · ${item.stock > 0 ? 'Disponible en el local' : 'Agotado'}`}
        icon="bag" onPress={() => setDetail(detail === item.id ? '' : item.id)} />
      {detail === item.id && <Card>
        <Text style={styles.kicker}>{item.category}{item.size ? ` · ${item.size}` : ''}</Text>
        <Text style={styles.copy}>{item.description || 'Consultá en la barbería para conocer más.'}</Text>
        <Action title="Cerrar detalle" kind="plain" onPress={() => setDetail('')} />
      </Card>}
    </View>)}
  </Screen>;
}
