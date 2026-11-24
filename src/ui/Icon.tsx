import Svg, { Circle, Path } from 'react-native-svg';

const shapes = {
  home: <Path d="m3 10 9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" />,
  calendar: <><Path d="M5 4h14a2 2 0 0 1 2 2v13a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V6a2 2 0 0 1 2-2zm2-2v4m10-4v4M3 9h18"/><Path d="m9 15 2 2 4-4"/></>,
  list: <><Path d="M8 5h12M8 12h12M8 19h12"/><Circle cx={4} cy={5} r={0.6}/><Circle cx={4} cy={12} r={0.6}/><Circle cx={4} cy={19} r={0.6}/></>,
  user: <><Circle cx={12} cy={7} r={3.5}/><Path d="M4 21v-1a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v1"/></>,
  scissors: <><Circle cx={6} cy={6} r={3}/><Circle cx={6} cy={18} r={3}/><Path d="m8 8 12 12m-6-10 6-6M8 16l4-4"/></>,
  arrow: <Path d="M4 12h15m-6-6 6 6-6 6"/>,
  back: <Path d="M20 12H5m6-6-6 6 6 6"/>,
  chevronDown: <Path d="m6 9 6 6 6-6"/>,
  chevronUp: <Path d="m6 15 6-6 6 6"/>,
  bag: <Path d="M5 8h14l2 12H3zM9 9V6a3 3 0 0 1 6 0v3"/>,
  mail: <Path d="M3 5h18v14H3zm0 1 9 7 9-7"/>,
  clock: <><Circle cx={12} cy={12} r={8.5}/><Path d="M12 7v5l3 2"/></>,
  check: <Path d="m5 12 4 4 10-10"/>,
  shuffle: <Path d="M4 6h3l10 12h3m-4-4 4 4-4 4M4 18h3l3-3m4-6 3-3h3m-4-4 4 4-4 4"/>,
  info: <><Circle cx={12} cy={12} r={9}/><Path d="M12 11v5m0-8h.1"/></>,
  refresh: <Path d="M20 4v6h-6M4 20v-6h6m10-4a8 8 0 0 0-14-4l-2 4m0 4a8 8 0 0 0 14 4l2-4"/>,
  connect: <Path d="M3 8a14 14 0 0 1 18 0M6 12a9 9 0 0 1 12 0m-9 4a4 4 0 0 1 6 0m-3 4h.1"/>,
};

export type IconName = keyof typeof shapes;
export function Icon({ name, color, size = 20 }: { name: IconName; color: string; size?: number }) {
  return <Svg width={size} height={size} accessible={false} viewBox="0 0 24 24" fill="none" stroke={color}
    strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round">{shapes[name]}</Svg>;
}
