export {};

interface Lemonsqueezy {
  Url: {
    Open: (checkoutUrl: string) => any;
  };
}

declare global {
  var LemonSqueezy: Lemonsqueezy;
  interface Window {
    createLemonSqueezy: () => void;
  }
}
