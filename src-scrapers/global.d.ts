// Globals the native shells (Android bridge, Capacitor) put on window
interface MoriNativeBridge {
  httpRequestAsync?(optionsJson: string, reqId: string): void;
  httpRequest?(optionsJson: string): string;
  cancelHttpRequest?(reqId: string): void;
}

interface Window {
  MoriMainBridge?: MoriNativeBridge;
  MoriShareBridge?: MoriNativeBridge;
  Capacitor?: any;
  __moriNativeCallbacks?: Record<string, (raw: string) => void>;
  __moriShareCallbacks?: Record<string, (raw: string) => void>;
}

// Only present when the bundle runs in the Node CLI
declare const Buffer: any;
