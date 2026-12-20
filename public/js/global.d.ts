// Globals the native shells, vendor scripts and app modules put on window
interface Window {
  MoriMainBridge?: any;
  MoriShareBridge?: any;
  Capacitor?: any;
  pdfjsLib?: any;
  PDFLib?: any;
  webkit?: any;
  webkitAudioContext?: typeof AudioContext;
  __moriNativeCallbacks?: Record<string, (raw: string) => void>;
  __moriFolderCallback?: Record<string, (path: string) => void>;
  __moriLiveSnifferCallback?: (data: any) => void;
  __moriDeps?: any;
  __MoriCoreScrapers?: any;
  __MORI_SHARE_URL?: string;
  _moriPlaylistDownloading?: boolean;
  _moriDownloadCancelled?: boolean;
  _moriActiveSimInterval?: any;
  _moriActiveDownloadsCount?: number;
  _moriActiveDownloadUrl?: string | null;
  _moriIsModalOpen?: boolean;
  _moriCancelDownload?: (...args: any[]) => any;
  // Functions modules expose for native callbacks and for each other
  toggleMoriFavorite?: (...args: any[]) => any;
  showToast?: (...args: any[]) => any;
  showFatalErrorModal?: (...args: any[]) => any;
  onDownloadFailed?: (...args: any[]) => any;
  onDownloadComplete?: (...args: any[]) => any;
  onMoriConfigReady?: (...args: any[]) => any;
  dismissPanel?: (...args: any[]) => any;
  cancelOrDismiss?: (...args: any[]) => any;
  checkAndMergePendingHistory?: (...args: any[]) => any;
  checkAndMergePendingHistorySync?: (...args: any[]) => any;
  safeSetMoriHistory?: (...args: any[]) => any;
  startAnalyze?: (...args: any[]) => any;
  moriStopAllMedia?: (...args: any[]) => any;
  moriPauseAllMedia?: (...args: any[]) => any;
  moriRefreshHistory?: (...args: any[]) => any;
  moriMergeShareHistoryList?: (...args: any[]) => any;
}

interface Navigator {
  connection?: any;
  mozConnection?: any;
  webkitConnection?: any;
}

// Expando fields set on media elements and player containers
interface HTMLMediaElement {
  _isStopped?: boolean;
}

interface HTMLElement {
  _cleanup?: () => void;
}
