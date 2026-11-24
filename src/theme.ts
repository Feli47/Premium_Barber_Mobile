import { Platform } from 'react-native';

export const color = {
  ink: '#151515',
  paper: '#f6f5f2',
  white: '#ffffff',
  line: '#deddd8',
  muted: '#575650',
  darkMuted: '#deddd8',
};

export const serif = Platform.select({ ios: 'Georgia', android: 'serif', default: 'Georgia, serif' });
