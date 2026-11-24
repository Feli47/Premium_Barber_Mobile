import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Text, View } from 'react-native';

import { problemText } from '../../agenda/api';
import { AppointmentActions } from '../../agenda/AppointmentActions';
import { useAgenda, useConnection } from '../../agenda/context';
import { dateTitle, isUpcoming, ownAppointments, statusLabel } from '../../agenda/rules';
import { formatPrice } from '../../catalog/services';
import { Action, Card, Choice, ConnectionProblem, Heading, Loading, Message, Row, Screen, styles } from '../../ui/Kit';

export default function Appointments() {
  const { origin } = useConnection();
  const { snapshot, busy, issue, refresh } = useAgenda();
  const [past, setPast] = useState(false);
  const [cancelled, setCancelled] = useState(false);
  const problem = issue || problemText(snapshot?.data.scheduleProblem);
  const customer = snapshot?.user?.role === 'client' && snapshot.user.active;
  const own = ownAppointments(snapshot);
  const shown = past ? own.filter((item) => !isUpcoming(item)).reverse() : own.filter((item) => isUpcoming(item));

  useFocusEffect(useCallback(() => { void refresh(); }, [refresh]));

  return <Screen top>
    <Heading tag="TU AGENDA" title="Mis turnos">Consultá tus reservas, cambialas o cancelalas antes de tu visita.</Heading>
    {!origin && <ConnectionProblem />}
    {origin && busy && !snapshot && <Loading title="Consultando tus turnos…" />}
    {problem && <Message title="No pudimos actualizar tu agenda" tone="issue" onRetry={() => void refresh()}>{problem}</Message>}
    {snapshot && !customer && <Card>
      <Text style={styles.itemTitle}>Ingresá para ver tus turnos</Text>
      <Action title="Iniciar sesión" icon="user" onPress={() => router.push('/cuenta')} />
      <Action title="Crear cuenta" kind="light" onPress={() => router.push({ pathname: '/cuenta', params: { modo: 'registro' } })} />
    </Card>}
    {customer && <>
      <Row title="Confirmaciones" detail="Avisos de reservas y cambios" icon="mail" onPress={() => router.push('/confirmaciones')} />
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <View style={{ flex: 1 }}><Choice title="Próximos" selected={!past} onPress={() => setPast(false)} /></View>
        <View style={{ flex: 1 }}><Choice title="Historial" selected={past} onPress={() => setPast(true)} /></View>
      </View>
      {cancelled && <Message title="Turno cancelado" tone="ok">Podés encontrarlo en el historial.</Message>}
      {shown.length === 0 && !problem && (past
        ? <Message title="Todavía no tenés turnos en el historial" />
        : <Card>
          <Text style={styles.itemTitle}>No tenés próximos turnos.</Text>
          <Action title="Reservar un turno" icon="calendar" onPress={() => router.navigate({ pathname: '/reservar', params: { turno: '', servicio: '' } })} />
        </Card>)}
      {shown.map((item) => <Card key={item.id}>
        <Text style={styles.kicker}>{statusLabel(item)}</Text>
        <Text style={styles.itemTitle}>{item.serviceName}</Text>
        <Text style={styles.copy}>{dateTitle(item.date)} · {item.time}</Text>
        <Text style={styles.copy}>{snapshot?.data.bookingBarbers?.find((b) => b.id === item.barberId)?.name ?? 'Tu barbero'} · {formatPrice(item.price)} UYU</Text>
        <Action title="Ver detalle del turno" icon="arrow" kind="light"
          onPress={() => router.push({ pathname: '/turno', params: { id: item.id } })} />
        <AppointmentActions item={item} disabled={busy || !!problem} onCancelled={() => setCancelled(true)} />
      </Card>)}
      <Text style={styles.copy}>Podés reprogramar o cancelar hasta 2 horas antes del turno.</Text>
      <Action title="Actualizar mis turnos" kind="plain" icon="refresh" disabled={busy} onPress={() => void refresh()} />
    </>}
  </Screen>;
}
