import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { problemText } from '../agenda/api';
import { useAgenda } from '../agenda/context';
import { dateTitle, localDay } from '../agenda/rules';
import { shiftDay } from '../agenda/staff';
import { formatPrice } from '../catalog/services';
import { color, serif } from '../theme';
import { Icon } from '../ui/Icon';
import { Loading, Message, styles } from '../ui/Kit';

export function useStaffClock() {
  const [now, setNow] = useState(Date.now);
  useFocusEffect(useCallback(() => {
    const update = () => setNow(Date.now());
    const timer = setInterval(update, 15000);
    queueMicrotask(update);
    return () => clearInterval(timer);
  }, []));
  return now;
}

export function useFocusRefresh() {
  const { refresh } = useAgenda();
  useFocusEffect(useCallback(() => { void refresh(); }, [refresh]));
}

export function StaffStatus() {
  const { snapshot, busy, issue, refresh } = useAgenda();
  const problem = problemText(snapshot?.data.scheduleProblem);
  if (issue || problem) return <Message tone="issue" title="La agenda no se pudo actualizar" onRetry={() => void refresh()}>
    {issue ?? problem}
  </Message>;
  return busy ? <Loading title="Actualizando agenda…"/> : null;
}

export function DateNav({ date, onChange, today = localDay(), prev = true, next = true }: {
  date: string; onChange: (value: string) => void; today?: string; prev?: boolean; next?: boolean;
}) {
  return <DateStepper label={date === today ? 'Hoy' : dateTitle(date)} detail={date === today ? dateTitle(date) : undefined}
    previous={prev ? () => onChange(shiftDay(date, -1)) : undefined}
    next={next ? () => onChange(shiftDay(date, 1)) : undefined}
    previousLabel="Día anterior" nextLabel="Día siguiente"/>;
}

export function DateStepper({ label, detail, previous, next, previousLabel, nextLabel }: {
  label: string; detail?: string; previous?: () => void; next?: () => void; previousLabel: string; nextLabel: string;
}) {
  return <View style={staffStyles.stepper}>
    <Pressable accessibilityRole="button" accessibilityLabel={previousLabel} accessibilityState={{ disabled: !previous }}
      onPress={previous} disabled={!previous} style={[staffStyles.arrow, !previous && staffStyles.faint]}><Icon name="back" color={color.ink}/></Pressable>
    <View style={staffStyles.stepperText}>
      <Text style={staffStyles.stepperTitle}>{label}</Text>
      {detail && <Text style={staffStyles.stepperDetail}>{detail}</Text>}
    </View>
    <Pressable accessibilityRole="button" accessibilityLabel={nextLabel} accessibilityState={{ disabled: !next }}
      onPress={next} disabled={!next} style={[staffStyles.arrow, !next && staffStyles.faint]}><Icon name="arrow" color={color.ink}/></Pressable>
  </View>;
}

export function Chips<T extends string>({ values, value, onChange, label, compact = false }: {
  values: readonly { value: T; label: string }[]; value: T; onChange: (value: T) => void; label: string; compact?: boolean;
}) {
  return <View accessibilityLabel={label} style={staffStyles.chips}>{values.map((item) => {
    const selected = item.value === value;
    return <Pressable key={item.value} accessibilityRole="radio" accessibilityState={{ checked: selected }}
      onPress={() => onChange(item.value)} style={({ pressed }) => [staffStyles.chip, compact && staffStyles.chipCompact, selected && staffStyles.chipActive, pressed && staffStyles.faint]}>
      <Text style={[staffStyles.chipText, selected && styles.invert]}>{item.label}</Text>
    </Pressable>;
  })}</View>;
}

export function DisclosureButton({ title, expanded, onPress, label }: {
  title: string; expanded: boolean; onPress: () => void; label?: string;
}) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ expanded }}
    onPress={onPress} style={({ pressed }) => [staffStyles.disclosure, pressed && staffStyles.faint]}>
    <Text style={styles.itemTitle}>{title}</Text>
    <Icon name={expanded ? 'chevronUp' : 'chevronDown'} color={color.ink} size={18}/>
  </Pressable>;
}

export function Amount({ value }: { value: number }) {
  return <Text style={styles.itemTitle}>{formatPrice(value)} UYU</Text>;
}

export function useReportData<T>(key: string, load: (signal: AbortSignal) => Promise<T>) {
  const [result, setResult] = useState<{ key: string; value?: T; error?: unknown } | null>(null);
  const [revision, setRevision] = useState(0);
  const requestKey = key + ':' + revision;
  const retry = () => setRevision((value) => value + 1);
  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal).then(
      (value) => { if (!controller.signal.aborted) setResult({ key: requestKey, value }); },
      (error: unknown) => { if (!controller.signal.aborted) setResult({ key: requestKey, error }); },
    );
    return () => controller.abort();
  }, [load, requestKey]);
  return { result: result?.key === requestKey ? result : null, retry };
}

export const staffStyles = StyleSheet.create({
  stepper: { flexDirection: 'row', alignItems: 'stretch', backgroundColor: color.white, borderColor: color.line, borderWidth: 1, borderRadius: 15, overflow: 'hidden' },
  stepperText: { flex: 1, justifyContent: 'center', padding: 8 },
  stepperTitle: { color: color.ink, fontSize: 15, fontWeight: '700', textAlign: 'center' },
  stepperDetail: { color: color.muted, fontSize: 13, textAlign: 'center' },
  arrow: { minWidth: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center', backgroundColor: color.white },
  faint: { opacity: 0.45 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  chip: { minHeight: 44, maxWidth: '100%', paddingHorizontal: 13, paddingVertical: 10, justifyContent: 'center', borderRadius: 10, backgroundColor: color.white, borderWidth: 1, borderColor: color.line },
  chipActive: { backgroundColor: color.ink, borderColor: color.ink },
  chipCompact: { flexGrow: 1, alignItems: 'center', paddingHorizontal: 9 },
  chipText: { color: color.ink, fontWeight: '600', fontSize: 14, flexShrink: 1 },
  disclosure: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, minHeight: 48, borderWidth: 1, borderColor: color.line, borderRadius: 11, paddingHorizontal: 12, paddingVertical: 8, backgroundColor: color.white },
  row: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 },
  rowText: { flex: 1, minWidth: 0, gap: 4 },
  bordered: { borderTopWidth: 1, borderColor: color.line, paddingTop: 12, marginTop: 4, gap: 8 },
  time: { fontSize: 23, fontFamily: serif, color: color.ink },
  sectionTitle: { fontSize: 26, fontFamily: serif, color: color.ink },
  number: { fontSize: 27, fontFamily: serif, color: color.ink, flexShrink: 1, textAlign: 'right' },
  redDot: { minWidth: 23, height: 23, paddingHorizontal: 6, borderRadius: 12, backgroundColor: '#ad2525', color: color.white, textAlign: 'center', lineHeight: 22, fontWeight: '800' },
});
