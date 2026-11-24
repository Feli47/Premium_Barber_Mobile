import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { Text, TextInput } from 'react-native';

import { ApiError, describe } from '../agenda/api';
import { useAgenda, useConnection } from '../agenda/context';
import { demoLogin, enableDemoAccess, roleHome, staffRole } from '../agenda/staff';
import type { StaffRole } from '../agenda/types';
import { Action, Card, ConnectionProblem, Heading, Message, Screen, styles } from '../ui/Kit';

export default function AccountForm() {
  const params = useLocalSearchParams<{ modo?: string; volver?: string; turno?: string; cuenta?: string }>();
  const [register, setRegister] = useState(params.modo === 'registro');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [visible, setVisible] = useState(false);
  const [notice, setNotice] = useState('');
  const [sending, setSending] = useState(false);
  const locked = useRef(false);
  const { origin } = useConnection();
  const { authenticate, snapshot } = useAgenda();
  const destination = roleHome(snapshot?.user);
  if (staffRole(snapshot?.user) && destination) return <Redirect href={destination}/>;
  const showDemo = enableDemoAccess(process.env.EXPO_PUBLIC_DEMO_ACCESS, origin);

  async function submit(demo?: StaffRole) {
    if (!origin || locked.current) return;
    if (!demo && register && name.trim().length < 2) { setNotice('Escribí tu nombre para crear la cuenta.'); return; }
    if (!demo && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) { setNotice('Escribí un correo válido.'); return; }
    if (!demo && !password) { setNotice('Ingresá tu contraseña.'); return; }

    locked.current = true;
    setSending(true);
    setNotice('');
    try {
      const user = await authenticate(demo ? demoLogin(demo)
        : { email: email.trim(), password, ...(register ? { name: name.trim() } : {}) }, demo);
      setPassword('');
      if (user.role === 'client') {
        if (params.volver === 'turno' && typeof params.turno === 'string' && params.turno)
          router.replace({ pathname: '/turno', params: { id: params.turno,
            ...(typeof params.cuenta === 'string' ? { cuenta: params.cuenta } : {}) } });
        else if (router.canGoBack()) router.back();
        else router.replace(params.volver === 'reservar' ? '/reservar' : '/perfil');
      }
    } catch (error) {
      setNotice(demo && error instanceof ApiError && error.code === 'auth.credentials'
        ? 'Esta API no reconoció la cuenta demo. Comprobá que el mismo acceso funcione en la web local o ingresá con tu cuenta del equipo.'
        : describe(error));
    } finally {
      locked.current = false;
      setSending(false);
    }
  }

  return <Screen>
    <Heading tag="PREMIUM BARBER" title={register ? 'Creá tu cuenta' : 'Iniciá sesión'}>
      {params.volver === 'reservar' ? 'Después de ingresar, vas a volver a tu reserva.' : 'Gestioná tus turnos desde el celular.'}
    </Heading>
    {!origin && <ConnectionProblem />}
    {!!notice && <Message title={register ? 'Revisá tus datos' : 'No pudimos iniciar sesión'} tone="issue">{notice}</Message>}
    {origin && <Card>
      {register && <>
        <Text style={styles.itemTitle}>Nombre</Text>
        <TextInput style={styles.input} value={name} onChangeText={setName} accessibilityLabel="Nombre"
          autoComplete="name" maxLength={60} editable={!sending}/>
      </>}
      <Text style={styles.itemTitle}>Correo electrónico</Text>
      <TextInput style={styles.input} value={email} onChangeText={setEmail} accessibilityLabel="Correo electrónico"
        autoCapitalize="none" autoCorrect={false} keyboardType="email-address" autoComplete="email" maxLength={200} editable={!sending}/>
      <Text style={styles.itemTitle}>Contraseña</Text>
      <TextInput style={styles.input} value={password} onChangeText={setPassword} accessibilityLabel="Contraseña"
        autoCapitalize="none" autoCorrect={false} secureTextEntry={!visible} autoComplete={register ? 'new-password' : 'current-password'}
        maxLength={128} onSubmitEditing={() => void submit()} editable={!sending}/>
      <Action title={visible ? 'Ocultar contraseña' : 'Mostrar contraseña'} kind="plain" onPress={() => setVisible(!visible)}/>
      {register && <Text style={styles.copy}>Usá al menos 8 caracteres, con letras y números.</Text>}
      <Action title={sending ? 'Un momento…' : register ? 'Crear cuenta' : 'Ingresar'} icon="arrow" disabled={sending} onPress={() => void submit()}/>
      <Action title={register ? 'Ya tengo cuenta' : 'Crear una cuenta'} kind="light" disabled={sending}
        onPress={() => { setRegister(!register); setPassword(''); setVisible(false); setNotice(''); }}/>
    </Card>}
    {!register && showDemo && <Card>
      <Text style={styles.kicker}>CUENTAS DE PRUEBA</Text>
      <Text style={styles.copy}>Usá los mismos perfiles demo de la web.</Text>
      <Action title="Acceder como admin demo" kind="light" disabled={sending} onPress={() => void submit('admin')}/>
      <Action title="Acceder como barbero demo" kind="light" disabled={sending} onPress={() => void submit('barber')}/>
    </Card>}
  </Screen>;
}
