import { File, Paths } from 'expo-file-system';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';

const A4 = { width: 595, height: 842 };

/** Turns a page into a PDF and opens the phone's own list of ways to send it. A browser opens its print window, which can also save a PDF. */
export async function sharePage(html: string, name: string): Promise<boolean> {
  try {
    if (Platform.OS === 'web') {
      printInBrowser(html);
      return true;
    }
    const { uri } = await Print.printToFileAsync({ html, ...A4 });
    // The phone names it at random. This is the name people see in WhatsApp.
    const file = new File(Paths.cache, `${name}.pdf`);
    if (file.exists) file.delete();
    await new File(uri).move(file);
    await Sharing.shareAsync(file.uri, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf', dialogTitle: name });
    return true;
  } catch {
    return false;
  }
}

function printInBrowser(html: string) {
  const frame = document.createElement('iframe');
  frame.style.display = 'none';
  frame.srcdoc = html;
  frame.onload = () => {
    frame.contentWindow!.onafterprint = () => frame.remove();
    frame.contentWindow!.print();
  };
  document.body.append(frame);
}
