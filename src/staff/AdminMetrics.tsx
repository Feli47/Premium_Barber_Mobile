import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { dateChip } from '../agenda/rules';
import { busiest } from '../agenda/staff';
import type { AnalyticsReport, MetricRow } from '../agenda/types';
import { formatPrice } from '../catalog/services';
import { color, serif } from '../theme';
import { Icon, type IconName } from '../ui/Icon';
import { Action, Card, styles } from '../ui/Kit';
import { DisclosureButton, staffStyles } from './ui';

export const sections = [
  { value: 'income', label: 'Ingresos' },
  { value: 'cancellations', label: 'Cancelaciones' },
  { value: 'operations', label: 'Operaciones' },
] as const;
export type Section = typeof sections[number]['value'];
const currency = (amount: number) => `${formatPrice(amount)} UYU`;

function Featured({ label, value, icon }: { label: string; value: string | number; icon: IconName }) {
  return <View style={reportStyles.featured}>
    <View style={staffStyles.row}>
      <Text style={reportStyles.featuredLabel}>{label}</Text>
      <Icon name={icon} color={color.darkMuted}/>
    </View>
    <Text style={reportStyles.featuredValue}>{value}</Text>
  </View>;
}

function Line({ label, value }: { label: string; value: string | number }) {
  return <View style={staffStyles.row}>
    <Text style={styles.copy}>{label}</Text>
    <Text style={[styles.itemTitle, reportStyles.lineValue]}>{value}</Text>
  </View>;
}

function Peak({ title, rows, unit, by, empty }: {
  title: string; rows: readonly MetricRow[]; unit: readonly [string, string]; by: string; empty: string;
}) {
  const [best, ...tied] = busiest(rows);
  return <View style={reportStyles.highlight}>
    <Text style={styles.copy}>{title}</Text>
    {best ? <>
      <Text style={styles.itemTitle}>{tied.length > 1 ? `Empate entre ${tied.length + 1} ${by}`
        : tied.length ? `${best.label} y ${tied[0]?.label}` : best.label}</Text>
      <Text style={styles.copy}>
        {best.count} {unit[best.count === 1 ? 0 : 1]}{tied.length ? ` por ${by === 'horarios' ? 'horario' : 'día'}` : ''}
      </Text>
    </> : <Text style={styles.itemTitle}>{empty}</Text>}
  </View>;
}

function Ranking({ title, rows, amount = false, units }: {
  title: string; rows: MetricRow[]; amount?: boolean; units?: readonly [string, string];
}) {
  const [all, setAll] = useState(false);
  return <Card>
    <Text accessibilityRole="header" style={styles.itemTitle}>{title}</Text>
    {!rows.length && <Text style={styles.copy}>Sin datos para este período.</Text>}
    {(all ? rows : rows.slice(0, 5)).map((row) => <View key={row.key} style={staffStyles.row}>
      <View style={staffStyles.rowText}>
        <Text style={styles.copy}>{row.label}</Text>
        {units && <Text style={styles.copy}>{row.count} {units[row.count === 1 ? 0 : 1]}</Text>}
      </View>
      <Text style={[styles.itemTitle, reportStyles.lineValue]}>{amount ? currency(row.amount) : row.count}</Text>
    </View>)}
    {rows.length > 5 && <Action title={all ? 'Ver menos' : `Ver los ${rows.length} resultados`}
      kind="plain" onPress={() => setAll((value) => !value)}/>}
  </Card>;
}

export function AdminMetrics({ report, section }: { report: AnalyticsReport; section: Section }) {
  const [expanded, setExpanded] = useState(false);
  const detail = <DisclosureButton title={expanded ? 'Ocultar detalle' : 'Ver detalle'}
    expanded={expanded} onPress={() => setExpanded((value) => !value)}/>;

  if (section === 'income') return <>
    <Featured label="Ingresos totales" icon="bag" value={currency(report.totalIncome)}/>
    <Card>
      <Line label="Cortes realizados" value={report.cuts}/>
      <Line label="Ventas de productos" value={report.salesCount}/>
    </Card>
    {detail}
    {expanded && <>
      <Card>
        <Text accessibilityRole="header" style={styles.itemTitle}>Desglose de ingresos</Text>
        <Line label="Ingresos por servicios" value={currency(report.serviceIncome)}/>
        <Line label="Ingresos por productos" value={currency(report.productIncome)}/>
        <Line label="Servicios realizados" value={report.completedServices}/>
        <Line label="Unidades vendidas" value={report.productUnits}/>
      </Card>
      <Ranking title="Ingresos por barbero" rows={report.incomeByBarber} amount units={['servicio', 'servicios']}/>
      <Ranking title="Ingresos por producto" rows={report.incomeByProduct} amount units={['unidad', 'unidades']}/>
    </>}
  </>;

  if (section === 'cancellations') return <>
    <Featured label="Cancelaciones registradas" icon="calendar" value={report.cancellationCount}/>
    <Card>
      <Peak title="Día de la semana con más cancelaciones" rows={report.cancellationsByWeekday}
        unit={['cancelación', 'cancelaciones']} by="días" empty="Sin cancelaciones"/>
    </Card>
    {detail}
    {expanded && <>
      <Ranking title="Cancelaciones por barbero" rows={report.cancellationsByBarber}/>
      <Ranking title="Cancelaciones por día de la semana" rows={report.cancellationsByWeekday}/>
      <Ranking title="Cancelaciones por fecha" rows={report.cancellationsByDate}/>
      <Ranking title="Cancelaciones por horario" rows={report.cancellationsByTime}/>
    </>}
  </>;

  return <>
    <Featured label="Reservas del período" icon="list" value={report.reservationCount}/>
    <Card>
      {report.reservationCount > 0 ? <>
        <Peak title="Día con más reservas" rows={report.peakReservationDays} by="días" unit={['reserva', 'reservas']} empty="Sin datos"/>
        <View style={reportStyles.divider}/>
        <Peak title="Horario con más reservas" rows={report.reservationsByTime} by="horarios" unit={['reserva', 'reservas']} empty="Sin datos"/>
      </> : <Text style={styles.copy}>Todavía no hay reservas para este período.</Text>}
    </Card>
    {detail}
    {expanded && <>
      <Ranking title="Horarios con más reservas" rows={report.reservationsByTime}/>
      <Ranking title="Fechas con más reservas" rows={report.peakReservationDays}/>
      <Ranking title={`Rangos de ${report.windowDays} días con más reservas`}
        rows={report.peakWindows.map((item) => ({ key: item.start, label: `${dateChip(item.start)} al ${dateChip(item.end)}`, count: item.count, amount: 0 }))}/>
    </>}
  </>;
}

const reportStyles = StyleSheet.create({
  featured: { backgroundColor: color.ink, borderRadius: 17, padding: 17, gap: 8 },
  featuredLabel: { color: color.darkMuted, fontSize: 14, fontWeight: '700', flexShrink: 1 },
  featuredValue: { color: color.white, fontSize: 32, fontFamily: serif },
  lineValue: { textAlign: 'right' },
  highlight: { gap: 3 },
  divider: { height: 1, backgroundColor: color.line },
});
