import { useState } from 'react';
import { Text } from 'react-native';

import type { pendingQueue } from '../agenda/staff';
import { Card, Choice, styles } from '../ui/Kit';
import { DisclosureButton } from './ui';

export function PendingFilter({ queue, onChange }: {
  queue: ReturnType<typeof pendingQueue>; onChange: (id: string) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const { options, selected } = queue;
  const label = (option: typeof selected) => `${option.name} · ${option.count}`;
  return <Card>
    <Text style={styles.kicker}>BARBERO</Text>
    <DisclosureButton title={label(selected)} label={`Filtrar pendientes por barbero: ${label(selected)}`}
      expanded={expanded} onPress={() => setExpanded((value) => !value)}/>
    {expanded && options.map((option) =>
      <Choice key={option.id} title={label(option)} selected={option.id === selected.id}
        onPress={() => { onChange(option.id); setExpanded(false); }}/>)}
  </Card>;
}
