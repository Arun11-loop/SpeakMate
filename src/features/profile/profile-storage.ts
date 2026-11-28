"use client";

import { useSyncExternalStore } from "react";
import { parseProfile, PROFILE_KEY, upsertProgress, type ProgressEntry } from "./profile-model";
const EVENT = "speakmate-profile-change";
function read(): string | null { try { return window.localStorage.getItem(PROFILE_KEY); } catch { return null; } }
function subscribe(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener(EVENT, callback);
  return () => { window.removeEventListener("storage", callback); window.removeEventListener(EVENT, callback); };
}
export function useProgress() { return parseProfile(useSyncExternalStore(subscribe, read, () => null)); }
export function saveProgress(entry: ProgressEntry) {
  const storage = window.localStorage;
  const entries = upsertProgress(parseProfile(storage.getItem(PROFILE_KEY)), { ...entry, savedAt: Date.now() });
  storage.setItem(PROFILE_KEY, JSON.stringify({ version: 1, entries }));
  window.dispatchEvent(new Event(EVENT));
}
export function clearProgress() {
  window.localStorage.removeItem(PROFILE_KEY);
  window.dispatchEvent(new Event(EVENT));
}
