import { Image } from 'react-native';

import { useLanguage } from '@/i18n/language';
import { choosePhoto, takePhoto, type PhotoResult } from '@/photo';
import { useOnce } from '@/use-once';
import { useMessage } from './message';
import { Button } from './ui';

type Props = { photo: string | null; onChange: (photo: string | null) => void; alt: string; take: string };

/** Takes or chooses one photo, then shows it. */
export function PhotoField({ photo, onChange, alt, take }: Props) {
  const { t } = useLanguage();
  const show = useMessage();
  const once = useOnce();
  const add = (from: () => Promise<PhotoResult>) =>
    once(async () => {
      const result = await from();
      if (result === 'refused') show(t('Nestly cannot use the camera. You can use a photo you have.'));
      else if (result === 'unreadable') show(t('This photo can’t be used. Please use another one.'));
      else if (result !== 'none') onChange(result.uri);
    });
  return photo ? (
    <>
      <Image source={{ uri: photo }} alt={alt} style={{ width: '100%', height: 220, borderRadius: 16 }} />
      <Button kind="other" label={t('Take the photo away')} onPress={once(() => onChange(null))} />
    </>
  ) : (
    <>
      <Button kind="other" label={take} onPress={add(takePhoto)} />
      <Button kind="other" label={t('Use a photo I have')} onPress={add(choosePhoto)} />
    </>
  );
}
