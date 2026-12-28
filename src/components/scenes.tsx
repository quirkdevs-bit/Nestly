import { useId, type ReactNode } from 'react';
import { View } from 'react-native';
import Svg, { Circle, Defs, G, LinearGradient, Path, RadialGradient, Rect, Stop } from 'react-native-svg';

import type { CommitteeData } from '@/data/types';

const roof = '#A9654A';
const wall = '#F7F3EA';
const skin = '#A8765A';

function Palm({ x, y, h, s = 1, color = '#5F8672' }: { x: number; y: number; h: number; s?: number; color?: string }) {
  const leaves = [-0.55, -0.1, 0.45, Math.PI + 0.55, Math.PI + 0.1, Math.PI - 0.45];
  return (
    <>
      <Path d={`M${x} ${y}Q${x + 3} ${y - h / 2} ${x} ${y - h}`} fill="none" stroke="#93887A" strokeWidth={3.6 * s} strokeLinecap="round" />
      <G x={x} y={y - h}>
        {leaves.map((a) => (
          <Path
            key={a}
            d={`M0 0Q${18 * Math.cos(a) * s} ${-13 * s + 9 * Math.sin(a) * s} ${30 * Math.cos(a) * s} ${14 * Math.sin(a) * s + 3 * s}`}
            fill="none"
            stroke={color}
            strokeWidth={4.2 * s}
            strokeLinecap="round"
          />
        ))}
        <Path d={`M0 0v${-15 * s}`} stroke={color} strokeWidth={3.6 * s} strokeLinecap="round" />
      </G>
    </>
  );
}

type FigureProps = { x: number; y: number; s: number; shirt: string; trousers: string; cap?: string; bag?: boolean };

function Figure({ x, y, s, shirt, trousers, cap = '#3B302B', bag }: FigureProps) {
  const arm = { fill: 'none', stroke: shirt, strokeWidth: 5.5, strokeLinecap: 'round' } as const;
  return (
    <G transform={`translate(${x} ${y}) scale(${s})`}>
      <Path d="M-7 -24h14l1 24h-6l-2 -15l-2 15h-6z" fill={trousers} />
      <Path d="M-10 -24v-16q0 -9 10 -9t10 9v16z" fill={shirt} />
      <Path d="M9 -42q5 6 5.5 15" {...arm} />
      <Path d="M-9 -42q-4 7 -4 16" {...arm} />
      <Circle cx={14.5} cy={-24.5} r={2.8} fill={skin} />
      <Circle cx={-13} cy={-23.5} r={2.8} fill={skin} />
      <Circle cx={0} cy={-57} r={7.5} fill={skin} />
      <Path d="M-7.6 -58a7.6 7.6 0 0 1 15.2 0q-7 -4 -15.2 0z" fill={cap} />
      {bag && (
        <>
          <Path d="M8 -19h13v10H8z" fill="#7A4A34" />
          <Path d="M11 -19q3.5 -7 7 0" fill="none" stroke="#7A4A34" strokeWidth={2} />
        </>
      )}
    </G>
  );
}

/** Scales a drawing to the screen's width without changing its proportions. */
function Scene({ label, viewBox, children }: { label: string; viewBox: [number, number, number, number]; children: ReactNode }) {
  return (
    <View accessible role="img" aria-label={label} style={{ width: '100%', aspectRatio: viewBox[2] / viewBox[3] }}>
      <Svg width="100%" height="100%" viewBox={viewBox.join(' ')}>
        {children}
      </Svg>
    </View>
  );
}

/** The resident's building, with their own window lit. */
export function HomeScene({ label, visitorWaiting = false, short }: { label: string; visitorWaiting?: boolean; /** Leaves room for more below it. */ short?: boolean }) {
  const mine = short ? 2 : 1; // The language button would cover the window further left.
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  const windows = Array.from({ length: 24 }, (_, i) => ({ row: Math.floor(i / 4), col: i % 4 }));
  return (
    <Scene label={label} viewBox={short ? [0, 94, 390, 149] : [0, 17, 390, 226]}>
      <Defs>
        <LinearGradient id={`sky${id}`} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#CFDFDF" />
          <Stop offset="1" stopColor="#F3EEE2" />
        </LinearGradient>
        <RadialGradient id={`glow${id}`}>
          <Stop offset="0" stopColor="#F6BE5C" stopOpacity={0.75} />
          <Stop offset="1" stopColor="#F6BE5C" stopOpacity={0} />
        </RadialGradient>
      </Defs>
      <Rect width={390} height={250} fill={`url(#sky${id})`} />
      <Circle cx={92} cy={112} r={19} fill="#FBF4E3" />
      <Path d="M0 142Q60 92 122 126T262 112T390 130V250H0z" fill="#BFD1CB" />
      <Path d="M0 168Q70 128 150 158T390 150V250H0z" fill="#A4BDB3" />
      <Path d="M0 186h390v14H0z" fill="#D5E3E4" />
      <Path d="M0 200Q120 188 390 200V250H0z" fill="#C3D3C0" />
      <Palm x={128} y={214} h={92} />
      <Palm x={24} y={212} h={112} s={1.1} color="#6B917D" />
      <Palm x={362} y={220} h={74} s={0.85} />
      <Rect x={158} y={44} width={182} height={180} fill={wall} />
      <Rect x={322} y={44} width={18} height={180} fill="#E3DDD0" />
      <Path d="M152 36h194v9H152z" fill={roof} />
      <Rect x={226} y={22} width={34} height={14} fill="#E3DDD0" />
      <Rect x={222} y={18} width={42} height={5} fill={roof} />
      {windows.map(({ row, col }) => {
        const x = 168 + col * 38;
        const y = 54 + row * 27;
        const lit = row === 2 && col === mine;
        return (
          <G key={`${row}-${col}`}>
            <Rect x={x} y={y} width={26} height={15} rx={1.5} fill={lit ? '#F2B751' : '#A9BDB8'} />
            <Path d={`M${x + 13} ${y}v15`} stroke={lit ? '#FFF3D6' : wall} strokeWidth={1.5} />
            <Path d={`M${x - 2} ${y + 18.5}h30`} stroke="#C9B8A2" strokeWidth={3} />
            {lit && <Circle cx={x + 4} cy={y + 14} r={3.6} fill="#5F8672" />}
            {lit && <Circle cx={x + 9} cy={y + 14.5} r={2.8} fill="#79A088" />}
          </G>
        );
      })}
      <Circle cx={181 + 38 * mine} cy={115} r={42} fill={`url(#glow${id})`} />
      <Path d="M0 224h390v26H0z" fill="#E4DDCE" />
      <Path d="M0 214h44v18H0zM102 214h288v18H102z" fill="#D3C8B6" />
      <Path d="M0 211h44v4H0zM102 211h288v4H102z" fill={roof} />
      <Path d="M40 200h9v32h-9zM97 200h9v32h-9z" fill={wall} />
      <Path d="M38 197h13v4H38zM95 197h13v4H95z" fill={roof} />
      {visitorWaiting && <Figure x={74} y={240} s={0.82} shirt="#C98F5A" trousers="#4F5F63" bag />}
    </Scene>
  );
}

/** The gate. Residents see the visitor; the guard's own home shows the guard alone. */
export function GateScene({ label, visitor = false }: { label: string; visitor?: boolean }) {
  return (
    <Scene label={label} viewBox={visitor ? [0, 0, 390, 270] : [0, 74, 390, 158]}>
      <Rect width={390} height={270} fill="#DCE7E4" />
      <Path d="M0 150Q90 92 200 132T390 118V270H0z" fill="#BFD1CB" />
      <Path d="M0 178Q110 144 390 170V270H0z" fill="#A9C1B6" />
      <Palm x={352} y={214} h={130} s={1.5} />
      <Palm x={300} y={212} h={92} s={1.1} color="#6B917D" />
      <Path d="M0 212h390v58H0z" fill="#E4DDCE" />
      <Path d="M0 150h22v72H0zM140 158h250v64H140z" fill={wall} />
      <Path d="M0 146h22v6H0zM140 152h250v7H140z" fill={roof} />
      <Path d="M20 84h14v140H20zM128 84h14v140h-14z" fill="#D3C8B6" />
      <Path d="M16 78h22v7H16zM124 78h22v7h-22z" fill={roof} />
      {[36, 51, 66, 81, 96, 111, 126].map((x) => (
        <Path key={x} d={`M${x} 96v124`} stroke="#6F8C86" strokeWidth={4} />
      ))}
      <Path d="M34 104h94M34 208h94" stroke="#6F8C86" strokeWidth={5} />
      {visitor ? (
        <>
          <Figure x={206} y={248} s={1.95} shirt="#7E9DB0" trousers="#3F5160" cap="#3F5160" />
          <Figure x={284} y={250} s={1.9} shirt="#C98F5A" trousers="#4F5F63" bag />
        </>
      ) : (
        <Figure x={206} y={222} s={1.45} shirt="#7E9DB0" trousers="#3F5160" cap="#3F5160" />
      )}
    </Scene>
  );
}

/** Every window is a flat; a lit window has paid. */
export function BlocksScene({ label, data }: { label: string; data: CommitteeData }) {
  const unpaid = new Set(data.owing.map((o) => o.flat));
  return (
    <Scene label={label} viewBox={[0, 14, 390, 236]}>
      <Rect width={390} height={250} fill="#CBDADB" />
      <Path d="M0 142Q60 82 122 116T262 102T390 120V250H0z" fill="#B7CAC5" />
      <Path d="M0 178Q70 138 150 168T390 160V250H0z" fill="#A4BDB3" />
      <Palm x={134} y={228} h={70} s={0.8} />
      <Palm x={257} y={228} h={62} s={0.75} color="#6B917D" />
      <Palm x={12} y={228} h={84} s={0.8} color="#6B917D" />
      <Palm x={379} y={228} h={58} s={0.7} />
      {data.blocks.map((block, b) => {
        const x = (390 - (data.blocks.length * 122 - 24)) / 2 + b * 122;
        const height = block.floors * 15 + 12;
        const top = 226 - height;
        return (
          <G key={block.name}>
            <Rect x={x} y={top} width={98} height={height} fill={wall} />
            <Rect x={x + 91} y={top} width={7} height={height} fill="#E3DDD0" />
            <Rect x={x - 4} y={top - 6} width={106} height={7} fill={roof} />
            {Array.from({ length: block.floors * block.flatsPerFloor }, (_, i) => {
              const floor = Math.floor(i / block.flatsPerFloor) + 1;
              const unit = (i % block.flatsPerFloor) + 1;
              const paid = !unpaid.has(`${block.name}-${floor * 100 + unit}`);
              return (
                <Rect key={i} x={x + 9 + (unit - 1) * 21} y={226 - floor * 15 - 3} width={14} height={9} rx={1} fill={paid ? '#EDB04A' : '#8FA5A3'} />
              );
            })}
          </G>
        );
      })}
      <Path d="M0 226h390v24H0z" fill="#E4DDCE" />
    </Scene>
  );
}
