import { router } from 'expo-router';
import { Fragment, useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { describe } from '../agenda/api';
import { useAgenda } from '../agenda/context';
import { dateTitle, isUpcoming, localDay, statusLabel } from '../agenda/rules';
import { closureActions, pendingLabel, pendingQueue, staffAppointments } from '../agenda/staff';
import type { Appointment, StaffRole } from '../agenda/types';
import { Action, Card, Heading, Message, Row, Screen, styles } from '../ui/Kit';
import { PendingFilter } from './PendingFilter';
import { Amount, Chips, DateNav, StaffStatus, staffStyles, useFocusRefresh, useStaffClock } from './ui';

type Decision = { item: Appointment; action: 'complete' | 'no-show' };
type Notice = { title: string; detail?: string; issue?: boolean };

export function StaffAgenda({ role }: { role: StaffRole }) {
  const { snapshot, client, refresh, busy, issue, logout } = useAgenda();
  const now = useStaffClock();
  useFocusRefresh();
  const today = localDay(now);
  const [selectedDay, setSelectedDay] = useState<string>();
  const date = selectedDay ?? today;
  const [barber, setBarber] = useState('');
  const [pendingBarber, setPendingBarber] = useState('');
  const [pendingOnly, setPendingOnly] = useState(false);
  const [decision, setDecision] = useState<Decision | null>(null);
  const [notice, setNotice] = useState<Notice>();
  const [sending, setSending] = useState(false);
  const locked = useRef(false);
  const barbers = snapshot?.data.bookingBarbers ?? [];
  const admin = role === 'admin';
  const teamPending = admin && pendingOnly;
  const appointments = staffAppointments(snapshot);
  const queue = pendingQueue(appointments, barbers, pendingBarber, now);
  const upcoming = appointments.find((item) => isUpcoming(item, now));
  const hasSchedule = !!snapshot && !snapshot.data.scheduleProblem && !issue;
  const rows = !hasSchedule || teamPending ? [] : pendingOnly ? queue.groups.flatMap((group) => group.items)
    : appointments.filter((item) => item.date === date && (!admin || !barber || item.barberId === barber));
  const barberName = (id: string) => barbers.find((person) => person.id === id)?.name ?? 'Barbero';

  async function close(input: Decision) {
    if (!client || locked.current) return;
    locked.current = true;
    setNotice(undefined);
    setSending(true);
    try {
      await client.closeAppointment(role, input.item.id, input.action);
      setDecision(null);
      if (await refresh()) setNotice({ title: input.action === 'complete' ? 'Turno marcado como realizado' : 'Ausencia registrada' });
      else setNotice({ title: 'El turno quedó actualizado', detail: 'Volvé a cargar la agenda para ver el cambio.' });
    } catch (error) {
      setNotice({ title: 'No pudimos cerrar el turno', detail: describe(error), issue: true });
      await refresh();
    } finally {
      locked.current = false;
      setSending(false);
    }
  }

  async function switchAccount() {
    if (locked.current) return;
    locked.current = true;
    setNotice(undefined);
    setSending(true);
    try {
      await logout();
      router.replace('/cuenta');
    } catch (error) {
      setNotice({ title: 'No pudimos cerrar sesión', detail: describe(error), issue: true });
    } finally {
      locked.current = false;
      setSending(false);
    }
  }

  function selectAgenda(pending: boolean) {
    setPendingOnly(pending);
    setDecision(null);
  }

  function renderAppointment(item: Appointment, showDate = false) {
    const options = closureActions(item, now);
    const label = item.status === 'confirmed' && !options.complete ? 'Confirmado' : statusLabel(item, now);
    const active = decision?.item.id === item.id;
    return <Card key={item.id}>
      <View style={staffStyles.row}>
        <View style={staffStyles.rowText}>
          <Text style={styles.itemTitle}>{item.clientName || 'Cliente de la agenda'}</Text>
          <Text style={styles.copy}>{item.serviceName}{admin ? ` · ${barberName(item.barberId)}` : ''}</Text>
          {showDate && <Text style={styles.copy}>{dateTitle(item.date)}</Text>}
        </View>
        <Text style={staffStyles.time}>{item.time}</Text>
      </View>
      <View style={staffStyles.row}>
        <Text style={styles.copy}>{label}{item.walkIn ? ' · Presencial' : ''}</Text><Amount value={item.price}/>
      </View>
      {active && decision ? <View style={staffStyles.bordered}>
        <Text style={styles.itemTitle}>{decision.action === 'complete' ? '¿Registrar el servicio como realizado?' : '¿Confirmar la ausencia?'}</Text>
        <Text style={styles.copy}>{decision.action === 'complete' ? 'El importe se incluirá en los resultados.' : 'Este turno quedará cerrado sin sumar ingresos.'}</Text>
        <Action title={sending ? 'Guardando…' : 'Confirmar cierre'} disabled={sending || busy} onPress={() => void close(decision)}/>
        <Action title="Volver" kind="light" disabled={sending} onPress={() => setDecision(null)}/>
      </View> : options.absence && <View style={staffStyles.bordered}>
        {options.complete && <Action title="Marcar como realizado" disabled={sending || busy} onPress={() => setDecision({ item, action: 'complete' })}/>}
        <Action title="Marcar ausencia" kind="light" disabled={sending || busy} onPress={() => setDecision({ item, action: 'no-show' })}/>
      </View>}
    </Card>;
  }

  return <Screen>
    <Heading tag={admin ? 'ADMINISTRACIÓN' : 'PANEL DE BARBERO'} title={admin ? 'Agenda del equipo' : 'Tu sillón, tu agenda'}>
      {snapshot?.user?.name}
    </Heading>
    <StaffStatus/>
    {notice && <Message title={notice.title} tone={notice.issue ? 'issue' : 'ok'}>{notice.detail}</Message>}
    {admin ? <>
      <Row title="Bloqueos" icon="clock" detail="Reservá tiempo en la agenda" onPress={() => router.push('/bloqueos')}/>
      <Row title="Reportes" icon="list" detail="Ingresos, cancelaciones y reservas" onPress={() => router.push('/reportes')}/>
    </> : <>
      {hasSchedule && <Card>
        <Text style={styles.kicker}>PRÓXIMO CLIENTE</Text>
        <Text style={styles.itemTitle}>{upcoming ? upcoming.clientName || 'Cliente de la agenda' : 'Sin próximos turnos'}</Text>
        {upcoming && <Text style={styles.copy}>{dateTitle(upcoming.date)} · {upcoming.time} · {upcoming.serviceName}</Text>}
      </Card>}
      <Row title="Agendar presencial" icon="user" detail="Registrá a un cliente en el local" onPress={() => router.push('/presencial')}/>
      <Row title="Mis resultados" icon="list" detail="Tus cortes e ingresos" onPress={() => router.push('/resultados')}/>
    </>}
    <Card>
      <View style={staffStyles.row}>
        <View style={staffStyles.rowText}><Text accessibilityRole="header" style={styles.itemTitle}>{pendingOnly ? 'Turnos pendientes' : 'Turnos'}</Text></View>
        {queue.total > 0 && hasSchedule && <Text accessibilityLabel={`${pendingLabel(queue.total)}${admin ? ' en el equipo' : ''}`} style={staffStyles.redDot}>!</Text>}
      </View>
      <Chips label="Vista de la agenda" value={pendingOnly ? 'pending' : 'calendar'} onChange={(value) => selectAgenda(value === 'pending')}
        values={[{ value: 'calendar', label: 'Agenda' }, { value: 'pending', label: `Pendientes${hasSchedule && queue.total ? ` (${queue.total})` : ''}` }]}/>
      {admin && !pendingOnly && <Chips label="Filtrar por barbero" value={barber} onChange={(value) => { setBarber(value); setDecision(null); }}
        values={[{ value: '', label: 'Todo el equipo' }, ...barbers.map((person) => ({ value: person.id, label: person.name }))]}/>}
      {!pendingOnly && <DateNav date={date} today={today} onChange={(value) => { setSelectedDay(value); setDecision(null); }}/>}
      {!pendingOnly && date !== today && <Action title="Volver a hoy" kind="plain" onPress={() => { setSelectedDay(undefined); setDecision(null); }}/>}
      {hasSchedule && !teamPending && <Text style={styles.copy}>{rows.length} {rows.length === 1 ? 'turno' : 'turnos'}</Text>}
    </Card>
    {hasSchedule && teamPending && <>
      <PendingFilter queue={queue} onChange={(id) => { setPendingBarber(id); setDecision(null); }}/>
      <Text accessibilityRole="header" accessibilityLiveRegion="polite" style={staffStyles.sectionTitle}>{pendingLabel(queue.selected.count)}</Text>
      {!queue.selected.count && <Message title="Todo al día">
        {queue.selected.id ? 'Este barbero no tiene turnos por cerrar.' : 'El equipo no tiene turnos por cerrar.'}
      </Message>}
      {queue.groups.map(({ date: groupDate, items }) => <Fragment key={groupDate}>
        <Text accessibilityRole="header" style={styles.itemTitle}>{dateTitle(groupDate)}</Text>
        {items.map((item) => renderAppointment(item))}
      </Fragment>)}
    </>}
    {hasSchedule && !teamPending && rows.length === 0 && <Message title={pendingOnly ? 'Todo al día' : 'Sin turnos para este día'}>
      {pendingOnly ? 'Los turnos sin cerrar aparecen acá a los 30 minutos de su inicio.' : 'Probá con otra fecha o revisá los próximos turnos.'}
    </Message>}
    {rows.map((item) => renderAppointment(item, pendingOnly))}
    <Pressable accessibilityRole="button" onPress={() => void refresh()} disabled={busy || sending}>
      <Text style={[styles.copy, { padding: 12, textAlign: 'center', textDecorationLine: 'underline' }]}>Actualizar agenda</Text>
    </Pressable>
    <Action title="Cambiar de cuenta" icon="user" kind="light" disabled={sending} onPress={() => void switchAccount()}/>
  </Screen>;
}
