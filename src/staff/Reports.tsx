import { useCallback, useState, type ReactNode } from 'react';
import { Text, View } from 'react-native';

import { ApiError, describe } from '../agenda/api';
import { useAgenda } from '../agenda/context';
import { dateChip, localDay } from '../agenda/rules';
import { reportPeriod, shiftPeriod, type PeriodKind } from '../agenda/staff';
import type { AnalyticsReport, BarberResults, StaffRole } from '../agenda/types';
import { formatPrice } from '../catalog/services';
import { Action, Card, Heading, Loading, Message, Screen, styles } from '../ui/Kit';
import { AdminMetrics, sections, type Section } from './AdminMetrics';
import { Chips, DateStepper, staffStyles, useReportData } from './ui';

const currency = (value: number) => `${formatPrice(value)} UYU`;

function Metric({ label, value }: { label: string; value: string | number }) {
  return <View style={staffStyles.row}><Text style={styles.copy}>{label}</Text>
    <Text style={staffStyles.number}>{value}</Text></View>;
}

function MyMetrics({ report }: { report: BarberResults }) {
  return <Card>
    <Metric label="Cortes realizados" value={report.cuts}/>
    <Metric label="Servicios realizados" value={report.services}/>
    <Metric label="Ingresos por servicios" value={currency(report.income)}/>
    <Metric label="Cancelaciones" value={report.cancellations}/>
    <Text style={styles.copy}>Solo los turnos marcados como realizados suman ingresos.</Text>
  </Card>;
}

export function Reports({ role }: { role: StaffRole }) {
  const { client } = useAgenda();
  const [kind, setKind] = useState<PeriodKind>('week');
  const [day, setDay] = useState<string>();
  const [section, setSection] = useState<Section>('income');
  const reference = day ?? localDay();
  const { from, to } = reportPeriod(kind, reference);
  const admin = role === 'admin';
  const load = useCallback(async (signal: AbortSignal): Promise<AnalyticsReport | BarberResults> => {
    if (!client) throw new ApiError('Conectá la app a Premium Barber para consultar los resultados.', 0);
    return admin ? client.adminReports({ from, to }, signal) : client.barberResults({ from, to }, signal);
  }, [client, from, to, admin]);
  const { result, retry } = useReportData(`${role}:${from}:${to}`, load);
  const today = localDay();
  let content: ReactNode;
  if (!result) content = <Loading title="Cargando resultados…"/>;
  else if (result.error) content = <Message title="No pudimos cargar este período" tone="issue" onRetry={retry}>{describe(result.error)}</Message>;
  else if (result.value) content = 'totalIncome' in result.value
    ? <AdminMetrics key={`${from}:${to}:${section}`} report={result.value} section={section}/>
    : <MyMetrics report={result.value}/>;

  return <Screen>
    <Heading tag={admin ? 'ADMINISTRACIÓN' : 'PANEL DE BARBERO'} title={admin ? 'Reportes del equipo' : 'Mis resultados'}>
      {admin ? 'Consultá los números del negocio por semana o mes.' : 'Revisá tu actividad y tus ingresos por servicios.'}
    </Heading>
    <Card>
      <Chips label="Período del reporte" value={kind} onChange={setKind}
        values={[{ value: 'week', label: 'Semana' }, { value: 'month', label: 'Mes' }]}/>
      <DateStepper label={`${dateChip(from)} – ${dateChip(to)}`} detail={from.slice(0, 4)}
        previousLabel="Período anterior" nextLabel="Período siguiente"
        previous={() => setDay(shiftPeriod(kind, reference, -1))}
        next={to < today ? () => setDay(shiftPeriod(kind, reference, 1)) : undefined}/>
      {to < today && <Action title="Período actual" kind="plain" onPress={() => setDay(undefined)}/>}
    </Card>
    {admin && <Chips label="Tipo de reporte" values={sections} compact value={section} onChange={setSection}/>}
    {content}
  </Screen>;
}
