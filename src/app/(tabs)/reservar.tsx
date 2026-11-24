import { randomUUID } from 'expo-crypto';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { ApiError, describe, problemText } from '../../agenda/api';
import { useAgenda, useConnection } from '../../agenda/context';
import { allowedDays, availableTimes, canChange, dateChip, dateTitle, ownAppointments, randomBarber, selection } from '../../agenda/rules';
import type { Appointment, Reservation } from '../../agenda/types';
import { CalendarCard } from '../../calendar/CalendarCard';
import { formatPrice } from '../../catalog/services';
import { useReminders } from '../../reminders/context';
import { color } from '../../theme';
import { Action, Card, Choice, ConnectionProblem, Heading, Loading, Message, Screen, styles } from '../../ui/Kit';

const labels = ['Servicio', 'Barbero', 'Fecha y hora', 'Confirmar'] as const;
type Step = 0 | 1 | 2 | 3;

function openBooking() {
  router.setParams({ turno: '', servicio: '' });
}
function ownBarberName(item: Appointment, barbers: { id: string; name: string }[]) {
  return barbers.find(({ id }) => item.barberId === id)?.name ?? 'Tu barbero';
}

export default function BookingScreen() {
  const { turno, servicio } = useLocalSearchParams<{ turno?: string; servicio?: string }>();
  const { snapshot, busy, issue, refresh } = useAgenda();
  const { origin } = useConnection();

  useFocusEffect(useCallback(() => { void refresh(); }, [refresh]));
  const appointment = ownAppointments(snapshot).find((item) => item.id === turno);
  if (!origin || !snapshot || (turno && !appointment)) {
    return <Screen top>
      <Heading tag="AGENDA" title={turno ? 'Reprogramar turno' : 'Reservar turno'} />
      {!origin && <ConnectionProblem />}
      {origin && busy && <Loading title="Consultando la agenda…" />}
      {issue && <Message title="No pudimos abrir la agenda" tone="issue" onRetry={() => void refresh()}>{issue}</Message>}
      {turno && !appointment && !busy && !issue && <Message title="Este turno no está disponible para modificar.">
        Revisá los datos actuales desde Mis turnos.
      </Message>}
      {turno && <Action title="Ir a Mis turnos" kind="light" onPress={() => { openBooking(); router.navigate('/mis-turnos'); }} />}
    </Screen>;
  }
  return <BookingFlow key={turno ? `turno-${turno}` : `nuevo-${servicio ?? ''}`} existing={appointment} initialService={servicio ?? ''} />;
}

function BookingFlow({ existing, initialService }: { existing?: Appointment; initialService: string }) {
  const { client, snapshot, busy, issue, refresh, recordAppointment } = useAgenda();
  const reminders = useReminders();
  const [original] = useState(() => existing);
  const bookingServices = snapshot?.data.bookingServices ?? [];
  const barbers = snapshot?.data.bookingBarbers ?? [];
  const dayOptions = allowedDays();
  const serviceKey = bookingServices.find((service) => service.id === initialService || service.id === `sql-service-${initialService}`)?.id ?? '';
  const [serviceId, setServiceId] = useState(original?.serviceId ?? serviceKey);
  const [barber, setBarber] = useState(original && !original.assignedRandom ? original.barberId : randomBarber);
  const [date, setDate] = useState(original?.date ?? dayOptions[0] ?? '');
  const [time, setTime] = useState(original?.time ?? '');
  const [step, setStep] = useState<Step>(original || serviceKey ? 1 : 0);
  const [receipt, setReceipt] = useState<Appointment | null>(null);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const locked = useRef(false);
  const operation = useRef<{ signature: string; id: string } | null>(null);

  const customer = snapshot?.user?.role === 'client' && snapshot.user.active;
  const service = bookingServices.find(({ id }) => id === serviceId);
  const price = original?.serviceId === serviceId ? original.price : service?.price;
  const available = availableTimes(snapshot, date, barber, original?.id);
  const barberName = barber === randomBarber ? 'Cualquier barbero' : barbers.find(({ id }) => id === barber)?.name;
  const problem = issue || problemText(snapshot?.data.scheduleProblem);
  const ready = !!client && !!service && !!barberName && available.includes(time) && price !== undefined && !problem;

  function restart() {
    setReceipt(null);
    setStep(0);
    setServiceId('');
    setBarber(randomBarber);
    setDate(dayOptions[0] ?? '');
    setTime('');
    setError('');
    operation.current = null;
    openBooking();
  }

  async function save() {
    if (!client || !customer || !ready || price === undefined || locked.current) return;
    const input = { serviceId, barberId: barber, date, time, expectedPrice: price,
      ...(original ? { editId: original.id, expectedSelection: selection(original) } : {}) };
    const signature = JSON.stringify(input);
    if (operation.current?.signature !== signature) operation.current = { signature, id: randomUUID() };
    const request: Reservation = { ...input, requestId: operation.current.id };
    locked.current = true;
    setSaving(true);
    setError('');
    try {
      const confirmed = await client.book(request);
      recordAppointment(confirmed);
      setReceipt(confirmed);
      void refresh();
    } catch (failure) {
      setError(describe(failure));
      if (failure instanceof ApiError && (failure.status === 409 || failure.status === 401)) {
        await refresh();
        if (['booking.unavailable', 'booking.overlap', 'booking.past_time'].includes(failure.code ?? '')) {
          setTime('');
          setStep(2);
        }
      }
    } finally {
      locked.current = false;
      setSaving(false);
    }
  }

  if (receipt) return <Screen top>
    <Heading tag="RESERVA CONFIRMADA" title={original ? 'Tu turno cambió' : '¡Nos vemos pronto!'} />
    <Message title={receipt.serviceName} tone="ok">{dateTitle(receipt.date)} · {receipt.time}</Message>
    <Card>
      <Text style={styles.itemTitle}>{ownBarberName(receipt, barbers)}</Text>
      <Text style={styles.copy}>Total: {formatPrice(receipt.price)} UYU · Pagás en la barbería.</Text>
    </Card>
    <CalendarCard item={receipt} disabled={busy || !!problem} />
    <Action title="Ver detalle del turno" kind="light" icon="arrow"
      onPress={() => router.push({ pathname: '/turno', params: { id: receipt.id } })} />
    <Action title="Ver Mis turnos" icon="arrow" onPress={() => { restart(); router.navigate('/mis-turnos'); }} />
    {reminders.supported && reminders.mode !== 'on' && <Action title="Configurar recordatorios" kind="plain" icon="clock"
      onPress={() => router.navigate('/perfil')} />}
    <Action title="Reservar otro turno" kind="light" onPress={restart} />
  </Screen>;

  if (original && !canChange(original)) return <Screen top>
    <Heading tag="AGENDA" title="Reprogramar turno" />
    <Message title="Este turno ya no admite cambios">Podés reprogramar hasta 2 horas antes.</Message>
    <Action title="Ir a Mis turnos" onPress={() => { openBooking(); router.navigate('/mis-turnos'); }} />
  </Screen>;

  const titles = ['Elegí un servicio', 'Elegí un barbero', 'Elegí fecha y hora', 'Revisá tu reserva'] as const;
  return <Screen top key={step}>
    <Heading tag={original ? 'REPROGRAMAR TURNO' : 'RESERVA EN LÍNEA'} title={titles[step]} />
    <View style={booking.progress} accessibilityLabel={`Paso ${step + 1} de 4: ${labels[step]}`}>
      {labels.map((label, i) => <View key={label} style={booking.progressPart}>
        <View style={[booking.line, i <= step && booking.lineActive]} />
        <Text style={[booking.partText, i === step && booking.partActive]}>{label}</Text>
      </View>)}
    </View>
    {!!error && <Message tone="issue" title="Revisá tu reserva">{error}</Message>}
    {problem && <Message tone="issue" title="No pudimos actualizar la disponibilidad" onRetry={() => void refresh()}>{problem}</Message>}
    {step === 0 && <>
      {bookingServices.length === 0 && !problem && <Message title="Por ahora no hay servicios para reservar." />}
      {bookingServices.map((item) => <Choice key={item.id} title={item.name}
        detail={`${formatPrice(original?.serviceId === item.id ? original.price : item.price)} UYU`}
        icon="scissors" selected={item.id === serviceId} onPress={() => { setServiceId(item.id); setError(''); }} />)}
      <Action title="Seguir: elegir barbero" icon="arrow" disabled={!service || !!problem} onPress={() => setStep(1)} />
    </>}
    {step === 1 && <>
      <Choice title="Cualquier barbero" detail="Te asignamos un profesional disponible." icon="shuffle"
        selected={barber === randomBarber} onPress={() => { if (barber !== randomBarber) setTime(''); setBarber(randomBarber); }} />
      {barbers.map((item) => <Choice key={item.id} title={item.name} icon="user" selected={barber === item.id}
        onPress={() => { if (item.id !== barber) setTime(''); setBarber(item.id); }} />)}
      {!barbers.length && !problem && <Message title="No hay barberos disponibles para reservar." />}
      <Action title="Seguir: fecha y hora" icon="arrow" disabled={!service || !barberName || !barbers.length || !!problem}
        onPress={() => { setStep(2); void refresh(); }} />
    </>}
    {step === 2 && <>
      <Text style={styles.copy}>Deslizá para ver más fechas. La hora se muestra en Uruguay.</Text>
      <ScrollView horizontal keyboardShouldPersistTaps="handled" showsHorizontalScrollIndicator contentContainerStyle={booking.days}>
        {dayOptions.map((option) => <Chip key={option} label={dateChip(option)} selected={date === option}
          onPress={() => { if (date !== option) setTime(''); setDate(option); setError(''); }}/>)}
      </ScrollView>
      <Text style={styles.itemTitle}>Horarios disponibles</Text>
      {busy && available.length === 0 && <Loading title="Buscando horarios…" />}
      {!busy && !problem && !available.length && <Message title="No hay horarios para esta fecha.">Probá otro día o elegí otro barbero.</Message>}
      <View style={booking.times}>
        {available.map((value) => <Chip key={value} label={value} selected={value === time} onPress={() => { setTime(value); setError(''); }}/>)}
      </View>
      <Action title="Revisar reserva" icon="arrow" disabled={!ready || busy} onPress={() => { setStep(3); setError(''); }} />
      <Action title="Actualizar horarios" icon="refresh" kind="plain" disabled={busy} onPress={() => void refresh()} />
    </>}
    {step === 3 && <>
      <Card>
        <Text style={styles.itemTitle}>{service?.name ?? 'Servicio'}</Text>
        <Text style={styles.copy}>{barberName}</Text>
        <Text style={styles.copy}>{dateTitle(date)} · {time} (UY)</Text>
        {price !== undefined && <Text style={styles.itemTitle}>{formatPrice(price)} UYU</Text>}
        <Text style={styles.copy}>Pagás en la barbería.</Text>
      </Card>
      {!available.includes(time) && !problem && !busy && <Message title="El horario ya no está disponible." tone="issue">
        Volvé al paso anterior y elegí otro.
      </Message>}
      {!customer && <>
        <Text style={styles.copy}>Ingresá para confirmar. Tu selección se conserva.</Text>
        <Action title="Iniciar sesión para confirmar" icon="user" disabled={!ready || busy}
          onPress={() => router.push({ pathname: '/cuenta', params: { volver: 'reservar' } })} />
      </>}
      {customer && <Action title={saving ? 'Confirmando…' : original ? 'Confirmar cambio' : 'Confirmar turno'} icon="check"
        disabled={!ready || saving || busy} onPress={() => void save()} />}
    </>}
    {step > 0 && <Action title={`Volver a ${labels[step - 1]?.toLowerCase()}`} kind="light" icon="back" disabled={saving}
      onPress={() => { setStep((step - 1) as Step); setError(''); }} />}
    {original && <Action title="Volver a Mis turnos" kind="plain" disabled={saving}
      onPress={() => { openBooking(); router.navigate('/mis-turnos'); }} />}
  </Screen>;
}

function Chip({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  return <Pressable accessibilityRole="radio" accessibilityState={{ checked: selected }} onPress={onPress}
    style={({ pressed }) => [booking.chip, selected && booking.chipActive, pressed && styles.dim]}>
    <Text style={[booking.chipText, selected && styles.invert]}>{label}</Text>
  </Pressable>;
}

const booking = StyleSheet.create({
  progress: { flexDirection: 'row', gap: 7 },
  progressPart: { flex: 1, gap: 5 },
  line: { height: 3, borderRadius: 2, backgroundColor: '#dad8d3' },
  lineActive: { backgroundColor: color.ink },
  partText: { color: color.muted, fontSize: 11, fontWeight: '600' },
  partActive: { color: color.ink, fontWeight: '800' },
  days: { gap: 7, paddingBottom: 8 },
  times: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  chip: { minWidth: 68, minHeight: 46, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 8,
    justifyContent: 'center', alignItems: 'center', borderColor: '#b5b3ad', borderWidth: 1, backgroundColor: color.white },
  chipActive: { backgroundColor: color.ink, borderColor: color.ink },
  chipText: { color: color.ink, fontSize: 14, fontWeight: '600' },
});
