import { Text } from 'react-native';

import { isUpcoming } from '../agenda/rules';
import type { Appointment } from '../agenda/types';
import { Action, Card, Message, styles } from '../ui/Kit';
import { useCalendar } from './context';

export function CalendarCard({ item, disabled = false }: { item: Appointment; disabled?: boolean }) {
  const calendar = useCalendar();
  const saved = calendar.links.some(({ key }) => key === item.id);
  if (!calendar.supported || (!saved && !isUpcoming(item))) return null;
  const notice = calendar.notice;
  const showNotice = notice && (!notice.key || notice.key === item.id);
  return <Card>
    <Text style={styles.kicker}>EN TU CELULAR</Text>
    <Text style={styles.itemTitle}>{saved ? 'Guardado en tu calendario' : 'Llevá tu turno al calendario'}</Text>
    <Text style={styles.copy}>Guardá esta reserva en el calendario Premium Barber de tu celular. Los cambios se sincronizan cuando abrís la app con conexión.</Text>
    {showNotice && <Message title={notice.title} tone={notice.issue ? 'issue' : 'ok'}>{notice.body}</Message>}
    {showNotice && notice.permission && <Action title="Abrir ajustes del celular" kind="light"
      onPress={() => void calendar.openSettings()} />}
    {saved && item.status !== 'cancelled' && <Action title={calendar.busy ? 'Un momento…' : 'Ver en mi calendario'}
      kind="light" icon="calendar" disabled={disabled || calendar.busy} onPress={() => void calendar.open(item.id)} />}
    {!saved && isUpcoming(item) && <Action title={calendar.busy ? 'Guardando…' : 'Agregar al calendario'}
      icon="calendar" disabled={disabled || calendar.busy} onPress={() => void calendar.add(item.id)} />}
    {showNotice && notice.issue && <Action title="Volver a sincronizar" kind="plain" icon="refresh"
      disabled={calendar.busy} onPress={calendar.retry} />}
    {saved && item.status === 'cancelled' && <Text style={styles.copy}>El evento se quitará del calendario al completar la sincronización.</Text>}
  </Card>;
}
