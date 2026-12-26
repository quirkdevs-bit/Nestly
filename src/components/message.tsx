import { createContext, use, useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Text } from '@/components/text';
import { colors, fonts, MAX_WIDTH } from '@/theme';

const MessageContext = createContext<(text: string) => void>(() => {});

/** A short message near the bottom that goes away by itself. */
export function MessageProvider({ children }: { children: ReactNode }) {
  const [text, setText] = useState('');
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const insets = useSafeAreaInsets();
  const show = useCallback((next: string) => {
    clearTimeout(timer.current);
    setText(next);
    timer.current = setTimeout(() => setText(''), 4000);
  }, []);
  // The next touch puts it away, so that it never covers the buttons of the page that follows.
  const hide = () => {
    clearTimeout(timer.current);
    setText('');
  };
  useEffect(() => () => clearTimeout(timer.current), []);
  return (
    <MessageContext value={show}>
      <View style={styles.all} onTouchStart={hide}>
        {children}
      </View>
      {!!text && (
        <View style={[styles.holder, { bottom: 80 + insets.bottom }]}>
          <Text role="status" accessibilityLiveRegion="polite" style={styles.text}>
            {text}
          </Text>
        </View>
      )}
    </MessageContext>
  );
}

export const useMessage = () => use(MessageContext);

const styles = StyleSheet.create({
  all: { flex: 1 },
  holder: { position: 'absolute', left: 0, right: 0, alignItems: 'center', paddingHorizontal: 20, pointerEvents: 'none' },
  text: { width: '100%', maxWidth: MAX_WIDTH - 40, backgroundColor: colors.ink, color: colors.white, borderRadius: 16, overflow: 'hidden', paddingHorizontal: 18, paddingVertical: 16, fontFamily: fonts.body, fontSize: 19, lineHeight: 27 },
});
