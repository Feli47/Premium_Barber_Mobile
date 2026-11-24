import { useRef, useState } from 'react';
import { Text, TextInput } from 'react-native';

import { describe } from '../agenda/api';
import { useAgenda } from '../agenda/context';
import { allowedDays, dateTitle, localDay, slots } from '../agenda/rules';
import { intervalOverlaps } from '../agenda/staff';
import { Chips, DateStepper, StaffStatus, useFocusRefresh, useStaffClock } from '../staff/ui';
import { Action, Card, Heading, Message, Screen, styles } from '../ui/Kit';

export default function Blocks() {
  const { snapshot, client, refresh, busy, issue } = useAgenda();
  const [selectedBarber, setBarber] = useState('');
  const [selectedDay, setDay] = useState<string>();
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [reason, setReason] = useState('');
  const [confirm, setConfirm] = useState<string>();
  const [notice, setNotice] = useState<{ title: string; issue?: string }>();
  const [saving, setSaving] = useState(false);
  const locked = useRef(false);
  const now = useStaffClock();
  const days = allowedDays(now);
  const index = Math.max(0, selectedDay ? days.indexOf(selectedDay) : 0);
  const date = days[index] ?? localDay(now);
  useFocusRefresh();
  const barbers = snapshot?.data.bookingBarbers ?? [];
  const barberId = barbers.some((item) => item.id === selectedBarber) ? selectedBarber : barbers[0]?.id ?? '';
  const blocks = snapshot?.data.blocks ?? [];
  const listed = blocks.filter((block) => block.barberId === barberId && block.date >= localDay(now))
    .sort((a, b) => a.date.localeCompare(b.date) || a.start.localeCompare(b.start));
  const endTimes = [...slots, '19:00'].filter((time) => time > start);
  const conflict = start && end && (
    blocks.some((block) => block.barberId === barberId && block.date === date && intervalOverlaps(start, end, block.start, block.end))
    || snapshot?.data.appointments.some((item) => item.barberId === barberId && item.date === date
      && item.status !== 'cancelled' && item.time >= start && item.time < end)
  );

  async function save(remove?: string) {
    if (!client || locked.current || (!remove && (!barberId || !start || !end || conflict))) return;
    locked.current = true;
    setSaving(true);
    setNotice(undefined);
    try {
      if (remove) {
        await client.removeBlock(remove);
        setConfirm(undefined);
      } else {
        await client.addBlock({ barberId, date, start, end, reason: reason.trim() });
        setStart('');
        setEnd('');
        setReason('');
      }
      await refresh();
      setNotice({ title: remove ? 'Horario liberado' : 'Horario bloqueado' });
    } catch (error) {
      setNotice({ title: remove ? 'No pudimos liberar el horario' : 'No pudimos bloquear el horario', issue: describe(error) });
      await refresh();
    } finally {
      locked.current = false;
      setSaving(false);
    }
  }

  return <Screen>
    <Heading tag="ADMINISTRACIÓN" title="Bloqueos">Marcá cuándo un barbero no estará disponible para nuevas reservas.</Heading>
    <StaffStatus/>
    {!!snapshot && !snapshot.data.scheduleProblem && !issue && (barbers.length > 0 ? <>
      <Card>
        <Text style={styles.itemTitle}>Barbero</Text>
        <Chips label="Barbero para el bloqueo" values={barbers.map((item) => ({ value: item.id, label: item.name }))}
          value={barberId} onChange={(value) => { if (!saving) { setBarber(value); setConfirm(undefined); } }}/>
        <Text style={styles.itemTitle}>Día</Text>
        <DateStepper label={dateTitle(date)} previousLabel="Día anterior disponible" nextLabel="Día siguiente disponible"
          previous={!saving && index > 0 ? () => setDay(days[index - 1]) : undefined}
          next={!saving && index < days.length - 1 ? () => setDay(days[index + 1]) : undefined}/>
        <Text style={styles.itemTitle}>Desde{start ? ` · ${start}` : ''}</Text>
        <Chips label="Inicio del bloqueo" values={slots.map((value) => ({ value, label: value }))} value={start}
          onChange={(value) => { if (!saving) { setStart(value); if (end <= value) setEnd(''); } }}/>
        {!!start && <>
          <Text style={styles.itemTitle}>Hasta{end ? ` · ${end}` : ''}</Text>
          <Chips label="Fin del bloqueo" values={endTimes.map((value) => ({ value, label: value }))} value={end}
            onChange={(value) => { if (!saving) setEnd(value); }}/>
        </>}
        <Text style={styles.itemTitle}>Motivo (opcional)</Text>
        <TextInput accessibilityLabel="Motivo del bloqueo" style={styles.input} value={reason}
          maxLength={80} onChangeText={setReason} placeholder="Ej. pausa del equipo" editable={!saving}/>
        {!!conflict && <Text style={styles.copy} accessibilityLiveRegion="polite">Ese tramo coincide con un turno o con otro bloqueo.</Text>}
        <Action title={saving ? 'Guardando…' : 'Bloquear horario'} icon="clock"
          disabled={saving || busy || !start || !end || !!conflict} onPress={() => void save()}/>
      </Card>
      {notice && <Message title={notice.title} tone={notice.issue ? 'issue' : 'ok'}>{notice.issue}</Message>}
      <Text accessibilityRole="header" style={styles.itemTitle}>Bloqueos vigentes</Text>
      {listed.length === 0 && <Message title="Sin bloqueos para este barbero"/>}
      {listed.map((block) => <Card key={block.id ?? `${block.date}-${block.start}`}>
        <Text style={styles.itemTitle}>{dateTitle(block.date)} · {block.start}–{block.end}</Text>
        <Text style={styles.copy}>{block.reason || 'No disponible'}</Text>
        {!!block.id && (confirm === block.id ? <>
          <Text style={styles.copy}>El horario volverá a quedar disponible para nuevas reservas.</Text>
          <Action title="Confirmar eliminación" disabled={saving || busy} onPress={() => void save(block.id)}/>
          <Action title="Mantener bloqueo" kind="light" disabled={saving} onPress={() => setConfirm(undefined)}/>
        </> : <Action title="Quitar bloqueo" kind="light" disabled={saving} onPress={() => setConfirm(block.id)}/>)}
      </Card>)}
    </> : <Message title="No hay barberos activos"/> )}
  </Screen>;
}
