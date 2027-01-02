'use client';
// what the app does natively because its WebView does not: sharing, saving a
// file, printing, filling the screen, permissions and the location. see
// PhonePlugin.kt on Android and PhonePlugin.swift on iPhone
import { useSyncExternalStore } from 'react';
import { registerPlugin } from '@capacitor/core';

type SohbaPhone = {
  share(o: { text: string } | { files: PhoneFile[] }): Promise<void>;
  save(o: PhoneFile): Promise<{ saved: boolean }>;
  print(o: { name: string; paper: string }): Promise<void>;
  fullscreen(o: { on: boolean }): Promise<void>;
  /** both questions, one after the other. locationAsked: it was not allowed before */
  askPermissions(): Promise<{ notifications: boolean; location: boolean; locationAsked: boolean }>;
  /** asks for the permission itself when it is missing */
  locate(): Promise<{ state: 'ok'; lat: number; lon: number } | { state: 'denied' | 'off' | 'none'; why?: string }>;
  openSettings(o: { which: 'location' | 'app' }): Promise<void>;
};
type PhoneFile = { name: string; mime: string; data: string };

type Cap = { isNativePlatform?: () => boolean; getPlatform?: () => string };
const cap = () => (typeof window === 'undefined' ? undefined : (window as unknown as { Capacitor?: Cap }).Capacitor);

/** true only inside the Android and iPhone apps, where the native side exists */
export const isNative = () => Boolean(cap()?.isNativePlatform?.());

/** the iPhone app, for the few places where the two phones differ */
export const isIOS = () => isNative() && cap()?.getPlatform?.() === 'ios';

const never = () => () => {};
/** the same answer for a screen: false in the prerendered page and while hydrating */
export const useNative = () => useSyncExternalStore(never, isNative, () => false);
export const useIOS = () => useSyncExternalStore(never, isIOS, () => false);

let cached: SohbaPhone | null = null;
export function phone(): SohbaPhone | null {
  if (!isNative()) return null;
  cached = cached ?? registerPlugin<SohbaPhone>('SohbaPhone');
  return cached;
}

/** a file as the bridge carries it */
export async function phoneFile(file: File): Promise<PhoneFile> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  let raw = '';
  // in pieces: one call with every byte is too many arguments
  for (let i = 0; i < bytes.length; i += 0x8000) raw += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return { name: file.name, mime: file.type || 'application/octet-stream', data: btoa(raw) };
}
