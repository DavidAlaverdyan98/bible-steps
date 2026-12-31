import { router } from 'expo-router';
import { useEffect } from 'react';

/**
 * D105: where the browser returns after Facebook (biblesteps://auth-callback). The sign-in reads
 * the address itself (expo-web-browser); on Android the link also opens this route, which only
 * goes back to the screen that started the sign-in.
 */
export default function AuthCallbackRoute() {
  useEffect(() => {
    if (router.canGoBack()) router.back();
    else router.replace('/');
  }, []);
  return null;
}
