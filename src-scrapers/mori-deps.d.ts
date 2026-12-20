// The app hands these to the bundle at runtime through window.__moriDeps
declare module "@mori/utils" {
  export const CHROME_DESKTOP_UA: string;
  export const CHROME_MOBILE_UA: string;
  export const CHROME_UA: string;
  export const SAFARI_MOBILE_UA: string;
  export let CapacitorHttp: any;
  export function getUserAgent(): string;
  export function getCookiesFromHeaders(headers: Record<string, any>): string;
  export function serializeData(obj: Record<string, any>): string;
  export function decodeSnapSave(data: string): string;
  export function extractFinalUrl(
    input: string | null | undefined,
  ): { url: string; isRender: boolean } | null;
  export function cleanUrl(url: string): string;
}

declare module "@mori/urlUtils" {
  export function getCleanUrl(text: string): string;
}
