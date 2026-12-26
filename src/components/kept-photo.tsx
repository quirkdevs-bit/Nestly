import { useEffect, useState } from 'react';
import { Image } from 'react-native';

import { useLanguage } from '@/i18n/language';
import { useSession } from '@/session';
import { colors } from '@/theme';
import { Body, Button } from './ui';

/** A number is a picture inside the app, for the made-up bills. */
type Props = { photo: string | number; of: 'problems' | 'bills'; alt: string };

/** A photo that is kept with a report or an expense. Online it is private, so a link to open it is asked for first. */
export function KeptPhoto({ photo, of, alt }: Props) {
  const { t } = useLanguage();
  const { photoLink } = useSession().shared;
  const [link, setLink] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [tries, setTries] = useState(0);
  useEffect(() => {
    if (typeof photo === 'number') return;
    let open = true;
    photoLink(photo, of)
      .catch(() => null)
      .then((found) => {
        if (!open) return;
        setLink(found);
        setFailed(!found);
      });
    return () => {
      open = false;
    };
  }, [photo, of, photoLink, tries]);

  // A bill is shown whole, so that it can be read.
  const style = of === 'bills' ? ({ width: '100%', height: 'auto', aspectRatio: 1, backgroundColor: colors.surface, borderRadius: 12 } as const) : ({ width: '100%', height: 260, borderRadius: 16 } as const);
  const fit = of === 'bills' ? 'contain' : 'cover';
  if (typeof photo === 'number') return <Image source={photo} alt={alt} resizeMode={fit} style={style} />;
  if (failed) {
    return (
      <>
        <Body>{t('The photo can’t be shown now.')}</Body>
        <Button kind="other" label={t('Try again')} onPress={() => setTries((n) => n + 1)} />
      </>
    );
  }
  if (!link) return <Body>{t('The photo is coming')}</Body>;
  return <Image source={{ uri: link }} alt={alt} resizeMode={fit} onError={() => setFailed(true)} style={style} />;
}
