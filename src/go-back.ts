import { router } from 'expo-router';

/** Back one screen, or to this person's home when there is none, such as after a web page is refreshed. */
export function goBack() {
  if (router.canGoBack()) router.back();
  else router.replace('/'); // Closed once signed in, so it leads to the landing screen.
}
