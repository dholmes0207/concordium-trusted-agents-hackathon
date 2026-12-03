// Opening the Concordium ID App from a page on the same phone (deep link), as Concordium's own
// @concordium/verification-web-ui 0.2.1 does (dist/constants/wallet.registry.js, utils/mobileAppDetection.js):
//   iOS and others: concordiumidapp://wc?uri=<encodeURIComponent(wc: URI)>
//   Android:        intent://wc?uri=<…>#Intent;scheme=concordiumidapp;package=com.idwallet.app;end
// Same scheme on testnet and mainnet. On a computer the page shows the QR code instead.
export const isIOS = () => /iPad|iPhone|iPod/.test(navigator.userAgent);
export const isAndroid = () => /android/i.test(navigator.userAgent);
/** `?mobile=1` forces the phone layout (for testing on a computer). */
export const isMobile = () => isIOS() || isAndroid() || new URLSearchParams(location.search).get('mobile') === '1';

export function idAppLink(wcUri: string): string {
  const enc = encodeURIComponent(wcUri);
  return isAndroid()
    ? `intent://wc?uri=${enc}#Intent;scheme=concordiumidapp;package=com.idwallet.app;end`
    : `concordiumidapp://wc?uri=${enc}`;
}
