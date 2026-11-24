import { randomUUID } from 'expo-crypto';
import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { Text, TextInput } from 'react-native';

import { describe } from '../agenda/api';
import { useAgenda } from '../agenda/context';
import { allowedDays, availableTimes, dateTitle, localDay } from '../agenda/rules';
import type { Appointment } from '../agenda/types';
import { formatPrice } from '../catalog/services';
import { Chips, DateStepper, StaffStatus, useFocusRefresh, useStaffClock } from '../staff/ui';
import { Action, Card, Choice, Heading, Message, Screen, styles } from '../ui/Kit';

export default function WalkInForm() {
  const { snapshot, client, refresh, busy, issue } = useAgenda();
  const [name, setName] = useState('');
  const [selectedDay, setDay] = useState<string>();
  const [serviceId, setService] = useState('');
  const [time, setTime] = useState('');
  const [notice, setNotice] = useState('');
  const [saved, setSaved] = useState<Appointment>();
  const [sending, setSending] = useState(false);
  const locked = useRef(false);
  const request = useRef<{ key: string; id: string } | null>(null);
  const now = useStaffClock();
  useFocusRefresh();
  const days = allowedDays(now);
  const index = Math.max(0, selectedDay ? days.indexOf(selectedDay) : 0);
  const date = days[index] ?? localDay(now);
  const services = snapshot?.data.bookingServices ?? [];
  const service = services.find((item) => item.id === serviceId);
  const barberId = snapshot?.user?.barberId;
  const times = barberId ? availableTimes(snapshot, date, barberId, undefined, now) : [];

  function selectDay(day: string) {
    setDay(day);
    setTime('');
    setNotice('');
  }

  async function submit() {
    if (!client || locked.current || !service || !times.includes(time)) return;
    if (name.trim().length < 2) { setNotice('Ingresá el nombre del cliente para guardar el turno.'); return; }
    locked.current = true;
    setSending(true);
    setNotice('');
    const input = { clientName: name.trim(), date, time, serviceId: service.id, expectedPrice: service.price };
    const key = JSON.stringify(input);
    if (request.current?.key !== key) request.current = { key, id: randomUUID() };
    try {
      setSaved(await client.walkIn({ ...input, requestId: request.current.id }));
      await refresh();
    } catch (error) {
      setNotice(describe(error));
      await refresh();
    } finally {
      locked.current = false;
      setSending(false);
    }
  }

  return <Screen>
    <Heading tag="PANEL DE BARBERO" title="Cliente presencial">Agendalo directamente en tu sillón.</Heading>
    {saved ? <>
      <Message title="Turno presencial confirmado" tone="ok">
        {`${saved.clientName} · ${dateTitle(saved.date)} · ${saved.time} · ${saved.serviceName}`}
      </Message>
      <Action title="Volver a mi agenda" onPress={() => router.back()}/>
    </> : <>
      <StaffStatus/>
      {!snapshot?.data.scheduleProblem && !issue && !!barberId && <>
        <Card>
          <Text style={styles.itemTitle}>Nombre del cliente</Text>
          <TextInput accessibilityLabel="Nombre del cliente" style={styles.input} value={name}
            placeholder="Nombre y apellido" maxLength={60} onChangeText={setName} editable={!sending}/>
        </Card>
        <Card>
          <Text style={styles.itemTitle}>1. Elegí el servicio</Text>
          {services.map((item) => <Choice key={item.id} title={item.name} detail={`${formatPrice(item.price)} UYU`}
            selected={serviceId === item.id} onPress={() => { if (!sending) setService(item.id); }}/>)}
          {!services.length && <Text style={styles.copy}>No hay servicios disponibles.</Text>}
        </Card>
        <Card>
          <Text style={styles.itemTitle}>2. Elegí día y horario</Text>
          <DateStepper label={dateTitle(date)} previousLabel="Día anterior disponible" nextLabel="Día siguiente disponible"
            previous={!sending && index > 0 ? () => selectDay(days[index - 1] ?? date) : undefined}
            next={!sending && index < days.length - 1 ? () => selectDay(days[index + 1] ?? date) : undefined}/>
          {times.length ? <Chips label="Horarios disponibles" value={time} onChange={(value) => { if (!sending) setTime(value); }}
            values={times.map((value) => ({ value, label: value }))}/>
            : <Text style={styles.copy}>No quedan horarios libres ese día. Probá con el siguiente.</Text>}
        </Card>
        {!!notice && <Message title="No pudimos guardar el turno" tone="issue">{notice}</Message>}
        <Action title={sending ? 'Agendando…' : 'Confirmar turno presencial'} icon="check"
          disabled={sending || busy || !service || !times.includes(time)} onPress={() => void submit()}/>
      </>}
      {snapshot?.user && !barberId && !snapshot.data.scheduleProblem &&
        <Message title="Tu perfil no tiene un sillón asignado" tone="issue">Pedile al administrador que revise tu cuenta.</Message>}
    </>}
  </Screen>;
}
