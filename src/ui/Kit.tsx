import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { color, serif } from '../theme';
import { Icon, type IconName } from './Icon';

export function Screen({ children, top = false }: { children: ReactNode; top?: boolean }) {
  return (
    <SafeAreaView style={styles.safe} edges={top ? ['top', 'left', 'right'] : ['left', 'right']}>
      <KeyboardAvoidingView style={styles.safe} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag">
          {children}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
export function Heading({ tag, title, children }: { tag: string; title: string; children?: ReactNode }) {
  return <View style={styles.block}><Text style={styles.kicker}>{tag}</Text>
    <Text accessibilityRole="header" style={styles.title}>{title}</Text>
    {children && <Text style={styles.copy}>{children}</Text>}</View>;
}
export function Action({ title, onPress, icon, kind = 'dark', disabled = false }: {
  title: string; onPress: () => void; icon?: IconName; kind?: 'dark' | 'light' | 'plain'; disabled?: boolean;
}) {
  const dark = kind === 'dark';
  return <Pressable accessibilityRole="button" accessibilityState={{ disabled }} disabled={disabled} onPress={onPress}
    style={({ pressed }) => [styles.action, styles[kind], (pressed || disabled) && styles.dim]}>
    <Text style={[styles.actionLabel, dark && styles.invert]}>{title}</Text>
    {icon && <Icon name={icon} color={dark ? color.white : color.ink} size={18} />}
  </Pressable>;
}
export function Card({ children }: { children: ReactNode }) {
  return <View style={styles.card}>{children}</View>;
}
export function Message({ title, children, tone = 'info', onRetry }: {
  title: string; children?: ReactNode; tone?: 'info' | 'issue' | 'ok'; onRetry?: () => void;
}) {
  return <View style={[styles.card, tone === 'issue' && styles.alert]} accessibilityLiveRegion="polite">
    <View style={styles.messageLine}>
      <Icon name={tone === 'ok' ? 'check' : 'info'} size={18} color={color.ink} />
      <Text style={styles.itemTitle} accessibilityRole={tone === 'issue' ? 'alert' : undefined}>{title}</Text>
    </View>
    {children && <Text style={styles.copy}>{children}</Text>}
    {onRetry && <Action title="Volver a intentar" kind="light" onPress={onRetry} icon="refresh" />}
  </View>;
}
export function Loading({ title = 'Cargando…' }: { title?: string }) {
  return <View style={[styles.card, styles.messageLine]} accessibilityRole="progressbar" accessibilityLabel={title}>
    <ActivityIndicator color={color.ink} /><Text style={styles.copy}>{title}</Text>
  </View>;
}
export function ConnectionProblem() {
  return <Card>
    <Text style={styles.itemTitle}>Falta conectar con Premium Barber</Text>
    <Text style={styles.copy}>Comprobá que el servidor esté abierto y que el celular y la PC compartan la misma red.</Text>
    <Action title="Configurar conexión" kind="light" icon="connect" onPress={() => router.push('/conexion')} />
  </Card>;
}
export function Choice({ title, detail, selected, onPress, icon }: {
  title: string; detail?: string; selected: boolean; onPress: () => void; icon?: IconName;
}) {
  return <Pressable accessibilityRole="radio" accessibilityState={{ checked: selected }} onPress={onPress}
    style={({ pressed }) => [styles.choice, selected && styles.choiceActive, pressed && styles.dim]}>
    {icon && <Icon name={icon} color={color.ink} size={21} />}
    <View style={styles.choiceText}><Text style={styles.itemTitle}>{title}</Text>
      {detail && <Text style={styles.copy}>{detail}</Text>}</View>
    <View style={[styles.radio, selected && styles.radioActive]}>
      {selected && <Icon name="check" color={color.white} size={15} />}
    </View>
  </Pressable>;
}
export function Row({ title, detail, icon, onPress }: { title: string; detail?: string; icon: IconName; onPress: () => void }) {
  return <Pressable accessibilityRole="button" onPress={onPress}
    style={({ pressed }) => [styles.choice, pressed && styles.dim]}>
    <View style={styles.tile}><Icon name={icon} color={color.ink} /></View>
    <View style={styles.choiceText}><Text style={styles.itemTitle}>{title}</Text>
      {detail && <Text style={styles.copy}>{detail}</Text>}</View>
    <Icon name="arrow" color={color.ink} size={18}/>
  </Pressable>;
}

export const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: color.paper },
  page: { width: '100%', maxWidth: 600, alignSelf: 'center', paddingHorizontal: 20, paddingTop: 19, paddingBottom: 32, gap: 16 },
  block: { gap: 6, paddingBottom: 1 },
  kicker: { color: color.muted, fontSize: 11, fontWeight: '800', letterSpacing: 2.3 },
  title: { color: color.ink, fontFamily: serif, fontSize: 35, letterSpacing: -0.75 },
  copy: { color: color.muted, fontSize: 14, lineHeight: 20, flexShrink: 1 },
  itemTitle: { color: color.ink, fontSize: 16, fontWeight: '700', flexShrink: 1 },
  card: { backgroundColor: color.white, borderWidth: 1, borderColor: color.line, borderRadius: 17, padding: 15, gap: 9 },
  alert: { backgroundColor: '#f0efec', borderColor: '#87857e' },
  action: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 48, paddingVertical: 10, paddingHorizontal: 14, borderRadius: 11 },
  dark: { backgroundColor: color.ink },
  light: { backgroundColor: color.white, borderWidth: 1, borderColor: '#b4b2ac' },
  plain: { backgroundColor: 'transparent' },
  actionLabel: { fontWeight: '700', fontSize: 15, color: color.ink, flexShrink: 1, textAlign: 'center' },
  invert: { color: color.white },
  dim: { opacity: 0.55 },
  messageLine: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  choice: { backgroundColor: color.white, borderWidth: 1, borderColor: color.line, borderRadius: 15, minHeight: 56, flexDirection: 'row', alignItems: 'center', padding: 13, gap: 11 },
  choiceActive: { borderColor: color.ink, backgroundColor: '#eeedea' },
  choiceText: { flex: 1, minWidth: 0, gap: 4 },
  radio: { width: 23, height: 23, borderRadius: 12, borderWidth: 1, borderColor: '#9b9994', alignItems: 'center', justifyContent: 'center' },
  radioActive: { backgroundColor: color.ink, borderColor: color.ink },
  tile: { width: 37, height: 37, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: '#eeedea' },
  input: { minHeight: 48, borderWidth: 1, borderColor: '#a4a19c', paddingHorizontal: 12, borderRadius: 11, color: color.ink, backgroundColor: color.white, fontSize: 16 },
});
