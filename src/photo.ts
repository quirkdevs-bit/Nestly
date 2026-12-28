import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';

export type PhotoResult = { uri: string } | 'none' | 'refused' | 'unreadable';

const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'] };
/** Longest side, in points of the picture. Enough to read a bill. */
const LONGEST = 2000;

/** A new picture with only what is seen. Phones write where a photo was taken inside the file, which for most people is their home. */
async function plain({ assets }: ImagePicker.ImagePickerResult): Promise<PhotoResult> {
  if (!assets?.[0]) return 'none';
  try {
    const picture = await ImageManipulator.manipulate(assets[0].uri, { maxWidth: LONGEST, maxHeight: LONGEST }).renderAsync();
    const { uri } = await picture.saveAsync({ format: SaveFormat.JPEG, compress: 0.6 });
    return { uri };
  } catch {
    return 'unreadable'; // Never the photo as it was.
  }
}

/** `refused`: the phone does not let Nestly use the camera, or has none. */
export async function takePhoto(): Promise<PhotoResult> {
  try {
    const { granted } = await ImagePicker.requestCameraPermissionsAsync();
    return granted ? await plain(await ImagePicker.launchCameraAsync(options)) : 'refused';
  } catch {
    return 'refused';
  }
}

/** The phone's own picker, which shows Nestly only the photo that was chosen. */
export async function choosePhoto(): Promise<PhotoResult> {
  try {
    return await plain(await ImagePicker.launchImageLibraryAsync(options));
  } catch {
    return 'none';
  }
}
