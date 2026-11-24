import { router } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';

import { problemText } from '../agenda/api';
import { useAgenda, useConnection } from '../agenda/context';
import { Action, Card, ConnectionProblem, Heading, Loading, Message, Row, Screen, styles } from '../ui/Kit';

export default function Confirmations() {
  const { origin } = useConnection();
  const { snapshot, busy, issue, refresh } = useAgenda();
  const [detail, setDetail] = useState('');
  const user = snapshot?.user;
  const problem = issue || problemText(snapshot?.data.notificationsProblem) || problemText(snapshot?.data.scheduleProblem);
  const notices = (snapshot?.data.notifications ?? []).filter((item) =>
    user?.role === 'client' && user.active && item.userId === user.id && item.recipient === 'Cliente')
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return <Screen>
    <Heading tag="MI CUENTA" title="Confirmaciones">Revisá los avisos de reserva, cambios y cancelaciones.</Heading>
    {!origin && <ConnectionProblem />}
    {origin && busy && !snapshot && <Loading />}
    {problem && <Message title="No pudimos actualizar tus avisos" tone="issue" onRetry={() => void refresh()}>{problem}</Message>}
    {snapshot && user?.role !== 'client' && !problem && <Card>
      <Text style={styles.copy}>Ingresá para ver los avisos de tus turnos.</Text>
      <Action title="Iniciar sesión" onPress={() => router.push('/cuenta')} />
    </Card>}
    {user?.role === 'client' && !problem && notices.length === 0 && <Message title="Todavía no tenés confirmaciones" />}
    {user?.role === 'client' && <Action title="Actualizar avisos" icon="refresh" kind="light" disabled={busy} onPress={() => void refresh()} />}
    {notices.map((item) => <View style={{ gap: 5 }} key={item.id}>
      <Row title={item.subject} detail={new Date(item.createdAt).toLocaleString('es-UY', { timeZone: 'America/Montevideo', dateStyle: 'short', timeStyle: 'short' })}
        icon="mail" onPress={() => setDetail(detail === item.id ? '' : item.id)} />
      {detail === item.id && <Card><Text style={styles.copy} selectable>{item.body}</Text></Card>}
    </View>)}
  </Screen>;
}
