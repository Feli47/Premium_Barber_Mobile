import { router } from 'expo-router';
import { Image, StyleSheet, Text, View } from 'react-native';

import { useAgenda, useConnection } from '../../agenda/context';
import { dateTitle, isUpcoming, ownAppointments } from '../../agenda/rules';
import { color, serif } from '../../theme';
import { Icon } from '../../ui/Icon';
import { Action, ConnectionProblem, Heading, Row, Screen, styles } from '../../ui/Kit';

export default function Home() {
  const { origin } = useConnection();
  const { snapshot, issue } = useAgenda();
  const next = ownAppointments(snapshot).find((item) => isUpcoming(item));
  return <Screen top>
    <View style={home.brand} accessible accessibilityLabel="Premium Barber">
      <View style={home.mark}><Icon name="scissors" color={color.white} size={23} /></View>
      <View><Text style={home.brandTop}>PREMIUM</Text><Text style={home.brandBottom}>BARBER</Text></View>
    </View>
    <View style={home.hero}>
      <Image source={require('../../../assets/barberia.jpg')} style={home.heroImage} resizeMode="cover" accessible={false} />
      <View style={home.heroCopy}>
        <Text style={home.eyebrow}>BARBERÍA CLÁSICA</Text>
        <Text style={home.title} accessibilityRole="header">Un buen corte{'\n'}empieza acá.</Text>
        <Text style={home.sub}>Tu tiempo. Tu estilo.</Text>
      </View>
    </View>
    <Action title="Reservar un turno" icon="arrow" onPress={() => router.navigate({ pathname: '/reservar', params: { turno: '', servicio: '' } })}/>
    {(!origin || issue) && <ConnectionProblem />}
    {next && <Row title="Tu próximo turno" detail={`${dateTitle(next.date)} · ${next.time}`} icon="calendar"
      onPress={() => router.push({ pathname: '/turno', params: { id: next.id } })} />}
    <View style={home.links}>
      <Heading tag="EXPLORÁ" title="Antes de tu visita" />
      <Row title="Servicios y precios" detail="Cortes, barba y combinaciones" icon="scissors" onPress={() => router.push('/servicios')} />
      <Row title="Productos" detail="Cuidado de barba y cabello" icon="bag" onPress={() => router.push('/productos')} />
    </View>
    <Text style={styles.copy}>Lunes a sábado · 09:00 a 19:00</Text>
  </Screen>;
}

const home = StyleSheet.create({
  brand: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  mark: { backgroundColor: color.ink, width: 43, height: 43, borderRadius: 13, justifyContent: 'center', alignItems: 'center' },
  brandTop: { fontSize: 16, fontWeight: '900', letterSpacing: 2.3, color: color.ink },
  brandBottom: { fontSize: 11, fontWeight: '600', letterSpacing: 4, color: color.ink },
  hero: { minHeight: 194, overflow: 'hidden', borderRadius: 21, backgroundColor: '#181818', justifyContent: 'center' },
  heroCopy: { paddingVertical: 23, paddingHorizontal: 19, gap: 7 },
  heroImage: { position: 'absolute', right: 0, top: 0, width: '71%', height: '100%' },
  eyebrow: { color: color.white, fontWeight: '700', fontSize: 10, letterSpacing: 2.5 },
  title: { color: color.white, fontFamily: serif, fontSize: 35, lineHeight: 38, letterSpacing: -0.5 },
  sub: { color: color.darkMuted, fontSize: 14 },
  links: { gap: 9, paddingTop: 4 },
});
