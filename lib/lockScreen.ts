'use client';
// the iPhone's lock screen: what is playing, with play and pause. the website and
// the Android app are left as they are
import { useEffect, useRef } from 'react';
import { isIOS } from '@/lib/phone';

type Sounding = { name: string; sub: string } | null;

export function useLockScreen(now: Sounding, playing: boolean, toggle: () => void) {
  const latest = useRef({ playing, toggle });
  latest.current = { playing, toggle };

  useEffect(() => {
    if (!isIOS()) return;
    // a page of ayahs is played by Web Audio: without this, silent mode mutes it
    const session = (navigator as unknown as { audioSession?: { type: string } }).audioSession;
    if (session) session.type = 'playback';
    const ms = navigator.mediaSession;
    if (!ms) return;
    // each button does one thing: a late tap must not turn a pause into a play
    ms.setActionHandler('play', () => { if (!latest.current.playing) latest.current.toggle(); });
    ms.setActionHandler('pause', () => { if (latest.current.playing) latest.current.toggle(); });
    return () => {
      ms.setActionHandler('play', null);
      ms.setActionHandler('pause', null);
    };
  }, []);

  const name = now?.name;
  const sub = now?.sub;
  useEffect(() => {
    if (!isIOS() || !navigator.mediaSession) return;
    navigator.mediaSession.metadata = name
      ? new MediaMetadata({ title: name, artist: sub, album: 'صُحبة', artwork: [{ src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' }] })
      : null;
  }, [name, sub]);

  useEffect(() => {
    if (!isIOS() || !navigator.mediaSession) return;
    navigator.mediaSession.playbackState = !name ? 'none' : playing ? 'playing' : 'paused';
  }, [name, playing]);
}
