// Globals the native shells and vendor scripts put on window
interface Window {
  MoriMainBridge?: any;
  Capacitor?: any;
  pdfjsLib?: any;
  PDFLib?: any;
  __moriLiveSnifferCallback?: (data: any) => void;
  webkit?: any;
  _moriPlaylistDownloading?: boolean;
  _moriDownloadCancelled?: boolean;
}
