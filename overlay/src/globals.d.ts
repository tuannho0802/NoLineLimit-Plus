// Globals injected by TradingView or by the NoLineLimit launcher at runtime.
// Declared here only so the editor / `npm run typecheck` stop flagging them.
interface Window {
  TV: any;
  TradingView: any;
  TradingViewApi: any;
  initData: any;
  user: any;
  webkitAudioContext: typeof AudioContext;
  __TV_DRAW_CSS__: any;
  __TV_DRAW_DISK_SEED__: any;
  __TV_DRAW_MOBILE__: any;
  __TV_DRAW_PRO__: any;
  __nllFetchHooked: any;
  __nllSyncCloudTemplates: any;
  tvDrawBridge: any;
  tvDrawLog: any;
  tvDrawStateChanged: any;
  tvDrawAction: any;
  __nllActionResult: any;
  __NLL_FEATURES__: any;
  __nllSetFeatures: any;
  __nllRestoreDb: any;
  __nllApplyDiskDb: any;
  __nllBgPrices: any;
  __nllReportResult: any;
  tvDrawRunPine: any;
  __TV_DRAW_PINE_RESOLVE__: any;
}

interface HTMLCanvasElement {
  __nllHooked?: boolean;
}
interface XMLHttpRequest {
  __nllMethod?: string;
  __nllUrl?: string;
}

declare const NLL_BUILD: string;

declare const NLL_VERSION: string;
interface HTMLCanvasElement { __nllComposited?: boolean }
interface MouseEvent {
  getCoalescedEvents?: () => PointerEvent[];
}
