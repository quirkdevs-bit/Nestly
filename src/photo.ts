import * as ImagePicker from 'expo-image-picker';

export type PhotoResult = { uri: string } | 'none' | 'refused';

const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.5 };
const first = ({ assets }: ImagePicker.ImagePickerResult): PhotoResult => (assets?.[0] ? { uri: assets[0].uri } : 'none');

/** `refused`: the phone does not let Nestly use the camera, or has none. */
export async function takePhoto(): Promise<PhotoResult> {
  try {
    const { granted } = await ImagePicker.requestCameraPermissionsAsync();
    return granted ? first(await ImagePicker.launchCameraAsync(options)) : 'refused';
  } catch {
    return 'refused';
  }
}

/** The phone's own picker, which shows Nestly only the photo that was chosen. */
export async function choosePhoto(): Promise<PhotoResult> {
  try {
    return first(await ImagePicker.launchImageLibraryAsync(options));
  } catch {
    return 'none';
  }
}
