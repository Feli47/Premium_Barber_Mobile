import { router } from 'expo-router';
import { useState } from 'react';
import { Linking, Text, TextInput } from 'react-native';

import { allowsAddress, useAgenda, useConnection } from '../agenda/context';
import { readConnectionAddress, servicesPath } from '../catalog/config';
import { Action, Card, Heading, Message, Screen, styles } from '../ui/Kit';

export default function Connection() {
  const { origin, detected, setOrigin } = useConnection();
  const { issue, refresh, busy } = useAgenda();
  const [draft, setDraft] = useState(origin ?? '');
  const [invalid, setInvalid] = useState('');
  const [showLink, setShowLink] = useState(false);

  function apply(value: string) {
    const address = readConnectionAddress(value);
    if (!allowsAddress(address)) {
      setInvalid('Ingresá la dirección de tu PC que muestra la terminal. No uses localhost desde el celular.');
      return;
    }
    setInvalid('');
    if (address === origin) void refresh();
    else setOrigin(address);
    if (router.canGoBack()) router.back();
    else router.replace('/');
  }

  return <Screen>
    <Heading tag="AYUDA" title="Conexión">Si la app no carga, verificá que tu PC y el celular estén en la misma red.</Heading>
    {issue && <Message title="La API no respondió como se esperaba" tone="issue">{issue}</Message>}
    <Card>
      <Text style={styles.itemTitle}>Dirección del servidor</Text>
      <TextInput style={styles.input} placeholder="Dirección de tu PC" value={draft} onChangeText={setDraft}
        accessibilityLabel="Dirección del servidor" autoCapitalize="none" autoCorrect={false} keyboardType="url" />
      {invalid && <Text accessibilityRole="alert" style={styles.copy}>{invalid}</Text>}
      <Action title="Usar esta dirección" icon="arrow" onPress={() => apply(draft)} disabled={busy && origin === draft} />
      {detected && detected !== draft && <Action title="Usar dirección detectada" kind="light" onPress={() => apply(detected)} />}
      {origin && <Action title="Probar en el navegador" kind="plain" icon="connect"
        onPress={() => { void Linking.openURL(`${origin}${servicesPath}`).catch(() => setShowLink(true)); }} />}
      {showLink && <Text selectable style={styles.copy}>{origin}{servicesPath}</Text>}
    </Card>
    <Text style={styles.copy}>En la PC, `npm run probar:lan` comprueba el catálogo y le pasa la dirección correcta a Expo.</Text>
  </Screen>;
}
