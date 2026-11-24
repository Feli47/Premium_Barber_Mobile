import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { Text } from 'react-native';

import { Action, Message, styles } from '../ui/Kit';
import { ApiError, describe } from './api';
import { useAgenda } from './context';
import { canChange, selection } from './rules';
import type { Appointment } from './types';

export function AppointmentActions({ item, disabled = false, onCancelled }: {
  item: Appointment; disabled?: boolean; onCancelled?: () => void;
}) {
  const { client, refresh, recordAppointment } = useAgenda();
  const [confirm, setConfirm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const locked = useRef(false);

  async function cancel() {
    if (!client || disabled || locked.current || !canChange(item)) return;
    locked.current = true;
    setSaving(true);
    setError('');
    try {
      await client.cancel(item.id, selection(item));
      recordAppointment({ ...item, status: 'cancelled' });
      setConfirm(false);
      onCancelled?.();
      await refresh();
    } catch (failure) {
      setError(describe(failure));
      if (failure instanceof ApiError && [401, 409].includes(failure.status)) {
        setConfirm(false);
        await refresh();
      }
    } finally {
      locked.current = false;
      setSaving(false);
    }
  }

  return <>
    {!!error && <Message title="Revisá la cancelación" tone="issue">{error}</Message>}
    {canChange(item) && (confirm ? <>
      <Text style={styles.itemTitle}>¿Querés cancelar este turno?</Text>
      <Text style={styles.copy}>El horario quedará libre para otra persona.</Text>
      <Action title={saving ? 'Cancelando…' : 'Sí, cancelar turno'} disabled={saving || disabled} onPress={() => void cancel()} />
      <Action title="Conservar el turno" kind="light" disabled={saving} onPress={() => setConfirm(false)} />
    </> : <>
      <Action title="Reprogramar" icon="calendar" kind="light" disabled={disabled || saving}
        onPress={() => router.navigate({ pathname: '/reservar', params: { turno: item.id, servicio: '' } })} />
      <Action title="Cancelar turno" kind="plain" disabled={disabled || saving}
        onPress={() => { setError(''); setConfirm(true); }} />
    </>)}
  </>;
}
