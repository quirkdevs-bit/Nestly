import type { ReactNode } from 'react';
import { StyleSheet, Text as PlainText, type TextProps } from 'react-native';

import { hindiFonts } from '@/theme';

// Assamese and Bengali end sentences with "।", which sits among the Hindi letters, so it does not count.
const HINDI = /[\u0900-\u0963\u0966-\u097F]/;

const hasHindi = (children: ReactNode): boolean => (Array.isArray(children) ? children.some(hasHindi) : typeof children === 'string' && HINDI.test(children));

/** The same style of letter in the right script. The Bengali fonts have no Hindi letters, and the Hindi ones no Bengali. */
export const fontFor = (children: ReactNode, font: string) => (hasHindi(children) && hindiFonts[font as keyof typeof hindiFonts]) || font;

/** Use this instead of React Native's Text. */
export function Text({ style, children, ...props }: TextProps) {
  const font = StyleSheet.flatten(style)?.fontFamily;
  return (
    <PlainText {...props} style={font ? [style, { fontFamily: fontFor(children, font) }] : style}>
      {children}
    </PlainText>
  );
}
