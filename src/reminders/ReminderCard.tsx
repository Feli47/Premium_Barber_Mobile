import { Text } from 'react-native';

import { Action, Card, Message, styles } from '../ui/Kit';
import { useReminders } from './context';

export function ReminderCard() {
  const { supported, mode, busy, issue, notice, canTest, enable, disable, sendTest, openSettings, retry } = useReminders();
  if (!supported) return null;

  return <>
    <Card>
      <Text accessibilityRole="header" style={styles.itemTitle}>Recordatorios de turnos</Text>
      <Text style={styles.copy}>Recibí un aviso en este celular 24 horas antes de tu turno.</Text>
      {mode === 'on' ? <>
        <Text style={styles.itemTitle}>Activados en este celular</Text>
        {canTest && <Action title="Probar un aviso" kind="light" icon="clock" disabled={busy} onPress={() => void sendTest()}/>}
        <Action title="Desactivar recordatorios" kind="plain" disabled={busy} onPress={() => void disable()}/>
      </> : <>
        <Action title="Activar recordatorios" icon="clock" disabled={busy} onPress={() => void enable()}/>
        {mode === 'blocked' && <>
          <Action title="Abrir ajustes del celular" kind="light" onPress={() => void openSettings()}/>
          <Action title="Desactivar recordatorios" kind="plain" disabled={busy} onPress={() => void disable()}/>
        </>}
      </>}
    </Card>
    {notice && <Message title={notice.title} tone={notice.issue ? 'issue' : 'ok'}>{notice.body}</Message>}
    {issue && <Message title="Los recordatorios no se pudieron sincronizar" tone="issue" onRetry={retry}>
      Tus turnos siguen disponibles en la agenda.
    </Message>}
  </>;
}
