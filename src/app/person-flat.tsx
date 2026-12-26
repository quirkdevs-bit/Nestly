import { Redirect, router } from 'expo-router';

import { FlatEntry } from '@/components/flat-entry';
import { BackButton } from '@/components/ui';
import { getFlatBlocks } from '@/data/sample';
import { goBack } from '@/go-back';
import { useLanguage } from '@/i18n/language';
import { useSession } from '@/session';

export default function PersonFlatScreen() {
  const { t } = useLanguage();
  const { person, access, flats, newPerson, setNewPerson } = useSession();
  if (!person || !newPerson.name || !newPerson.role) return <Redirect href={access.setup ? '/people' : '/residents'} />;
  return (
    <FlatEntry
      title={t('Which flat do they live in?')}
      {...(flats ? { flats } : { blocks: getFlatBlocks(person) })}
      back={<BackButton onPress={goBack} />}
      onFlat={(flat) => {
        setNewPerson((p) => ({ ...p, flat }));
        router.push('/person-home');
      }}
    />
  );
}
