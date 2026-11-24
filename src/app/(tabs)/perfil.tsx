import { router } from 'expo-router';
import { useState } from 'react';
import { Text } from 'react-native';

import { describe } from '../../agenda/api';
import { useAgenda, useConnection } from '../../agenda/context';
import { ReminderCard } from '../../reminders/ReminderCard';
import { Action, Card, ConnectionProblem, Heading, Loading, Message, Row, Screen, styles } from '../../ui/Kit';

export default function Profile() {
  const { origin } = useConnection();
  const { snapshot, busy, issue, refresh, logout } = useAgenda();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const user = snapshot?.user;
  const customer = user?.role === 'client' && user.active;

  async function leave() {
    if (saving) return;
    setSaving(true);
    setError('');
    try { await logout(); }
    catch (problem) { setError(describe(problem)); }
    finally { setSaving(false); }
  }

  return <Screen top>
    <Heading tag="TU ESPACIO" title="Perfil">Tu cuenta y las confirmaciones de tus turnos.</Heading>
    {!origin && <ConnectionProblem />}
    {origin && busy && !snapshot && <Loading title="Comprobando la sesión…" />}
    {issue && <Message title="No pudimos cargar tu perfil" tone="issue" onRetry={() => void refresh()}>{issue}</Message>}
    {!!error && <Message title="No pudimos cerrar sesión" tone="issue">{error}</Message>}
    {customer && <>
      <Card>
        <Text style={styles.kicker}>CUENTA DE CLIENTE</Text>
        <Text style={styles.itemTitle}>{user.name}</Text>
        <Text selectable style={styles.copy}>{user.email}</Text>
      </Card>
      <ReminderCard />
    </>}
    {snapshot && !user && <Card>
      <Text style={styles.itemTitle}>Ingresá a Premium Barber</Text>
      <Text style={styles.copy}>Reservá y revisá tus turnos desde acá.</Text>
      <Action title="Iniciar sesión" onPress={() => router.push('/cuenta')} icon="user" />
      <Action title="Crear cuenta" kind="light" onPress={() => router.push({ pathname: '/cuenta', params: { modo: 'registro' } })} />
    </Card>}
    {user && !customer && <Message title="Esta app es para clientes">Cerrá esta sesión para ingresar con una cuenta de cliente.</Message>}
    <Row title="Confirmaciones" detail="Avisos sobre tus reservas" icon="mail" onPress={() => router.push('/confirmaciones')} />
    <Row title="Ayuda de conexión" detail="Abrí el diagnóstico si algo no carga" icon="connect" onPress={() => router.push('/conexion')} />
    {user && <Action title={saving ? 'Cerrando…' : 'Cerrar sesión'} kind="light" disabled={saving} onPress={() => void leave()} />}
  </Screen>;
}
