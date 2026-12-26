import { useState, type ReactNode } from 'react';
import { View } from 'react-native';

import { findFlat, getBlocks } from '@/data/sample';
import { useLanguage } from '@/i18n/language';
import { NumberEntry } from './keypad';
import { Body, Button, Choice, Footer, Heading, Problem, Screen } from './ui';

type Props = { title: string; blocks?: Parameters<typeof findFlat>[2]; /** Every flat there is, when floors differ. */ flats?: string[]; hint?: string; back: ReactNode; onFlat: (flat: string) => void };

/** Asks for a flat: its block, then its number on the large pad. */
export function FlatEntry({ title, blocks, flats, hint, back, onFlat }: Props) {
  const { t } = useLanguage();
  const [block, setBlock] = useState('');
  const [number, setNumber] = useState('');
  const [problem, setProblem] = useState('');

  const names = flats ? [...new Set(flats.map((f) => f.slice(0, f.lastIndexOf('-'))))] : (blocks?.map((b) => b.name) ?? getBlocks());

  const next = () => {
    if (!block) return setProblem(t('Choose a block.'));
    const named = `${block}-${Number(number)}`;
    const flat = flats ? flats.find((f) => f === named) : findFlat(block, number, blocks);
    if (!flat) return setProblem(t('Block {0} has no such flat.', block));
    onFlat(flat);
  };

  return (
    <Screen
      footer={
        <Footer>
          <Problem>{problem}</Problem>
          <Button label={t('Next')} onPress={next} />
        </Footer>
      }>
      {back}
      <Heading>{title}</Heading>
      <View style={{ flexDirection: 'row', gap: 12 }}>
        {names.map((name) => (
          <Choice
            key={name}
            label={name}
            spoken={t('Block {0}', name)}
            chosen={name === block}
            style={{ flex: 1, minHeight: 66 }}
            onPress={() => {
              setBlock(name);
              setProblem('');
            }}
          />
        ))}
      </View>
      <NumberEntry
        value={number}
        length={4}
        onChange={(next) => {
          setNumber(next);
          setProblem('');
        }}
      />
      {hint && <Body style={{ fontSize: 18, lineHeight: 26 }}>{hint}</Body>}
    </Screen>
  );
}
