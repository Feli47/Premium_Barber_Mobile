import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { problemText } from '../agenda/api';
import { AppointmentActions } from '../agenda/AppointmentActions';
import { useAgenda, useConnection } from '../agenda/context';
import { appointmentAccess } from '../agenda/detail';
import { dateTitle, isUpcoming, statusLabel } from '../agenda/rules';
import { roleHome } from '../agenda/staff';
import { CalendarCard } from '../calendar/CalendarCard';
import { formatPrice } from '../catalog/services';
import { color, serif } from '../theme';
import { Action, Card, ConnectionProblem, Heading, Loading, Message, Screen, styles } from '../ui/Kit';

export default function AppointmentDetail() {
  const params = useLocalSearchParams<{ id?: string; cuenta?: string }>();
  const id = typeof params.id === 'string' ? params.id : '';
  const expected = typeof params.cuenta === 'string' ? params.cuenta : undefined;
  const { origin } = useConnection();
  const { snapshot, busy, issue, refresh } = useAgenda();
  const access = appointmentAccess(snapshot, id, expected);
  const problem = issue || problemText(snapshot?.data.scheduleProblem);
  useFocusEffect(useCallback(() => { void refresh(); }, [refresh]));

  return <Screen>
    <Heading tag="TU RESERVA" title="Tu turno, a mano." />
    {!origin && <ConnectionProblem />}
    {busy && <Loading title="Consultando tu reserva…" />}
    {!!problem && <Message title="No pudimos actualizar el turno" tone="issue" onRetry={() => void refresh()}>{problem}</Message>}
    {access.kind === 'login' && <Card>
      <Text style={styles.itemTitle}>Ingresá para ver tu reserva</Text>
      <Text style={styles.copy}>Después de iniciar sesión, volvés directamente a este turno.</Text>
      <Action title="Iniciar sesión" icon="user" onPress={() => router.push({ pathname: '/cuenta',
        params: { volver: 'turno', turno: id, ...(expected ? { cuenta: expected } : {}) } })} />
    </Card>}
    {access.kind === 'account' && <Message title="Este aviso corresponde a otra cuenta">
      Abrí la reserva con la cuenta de cliente que la realizó. Podés cambiar de cuenta desde tu perfil.
    </Message>}
    {access.kind === 'missing' && !busy && !problem && <Message title="No encontramos este turno en tu cuenta">
      Revisá tus reservas desde Mis turnos. El aviso no crea una reserva nueva.
    </Message>}
    {access.kind === 'found' && <>
      <Card>
        <Text style={styles.kicker}>{statusLabel(access.item).toLocaleUpperCase('es-UY')}</Text>
        <Text style={styles.itemTitle}>{access.item.serviceName}</Text>
        <Text style={styles.copy}>{dateTitle(access.item.date)}</Text>
        <View style={detail.line}>
          <Text style={detail.time}>{access.item.time}</Text>
          <Text style={styles.copy}>Hora de Uruguay · UTC−3</Text>
        </View>
        <View style={detail.separator} />
        <Text style={styles.kicker}>TE ESPERA</Text>
        <Text style={styles.itemTitle}>{snapshot?.data.bookingBarbers?.find((barber) => barber.id === access.item.barberId)?.name ?? 'Tu barbero'}</Text>
        <Text style={styles.copy}>{formatPrice(access.item.price)} UYU · Pagás en la barbería.</Text>
      </Card>
      {access.item.status === 'cancelled' && <Message title="Este turno fue cancelado">Podés elegir otro horario desde Reservar.</Message>}
      <CalendarCard item={access.item} disabled={busy || !!problem} />
      <AppointmentActions key={access.item.id} item={access.item} disabled={busy || !!problem} />
      {isUpcoming(access.item) && <Text style={styles.copy}>Podés reprogramar o cancelar hasta 2 horas antes del turno.</Text>}
    </>}
    <Action title={snapshot?.user?.role === 'client' ? 'Ver Mis turnos' : 'Ir a mi perfil'} kind="plain" icon="back"
      onPress={() => router.navigate(snapshot?.user?.role === 'client' ? '/mis-turnos' : roleHome(snapshot?.user) ?? '/perfil')} />
  </Screen>;
}

const detail = StyleSheet.create({
  line: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', columnGap: 14, rowGap: 4 },
  time: { color: color.ink, fontFamily: serif, fontSize: 44 },
  separator: { height: 1, backgroundColor: color.line, marginVertical: 7 },
});
