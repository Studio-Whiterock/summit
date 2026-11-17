import { liveQuery } from 'dexie';
import { useCallback, useEffect, useState } from 'react';
import type { WxtStorageItem } from 'wxt/utils/storage';

/** A chrome.storage.local item as React state, kept in sync across the panel and the full page. */
export function useStorageItem<T>(item: WxtStorageItem<T, Record<string, unknown>>): [T | undefined, (v: T) => Promise<void>] {
  const [value, setValue] = useState<T | undefined>(undefined);
  useEffect(() => {
    let live = true;
    void item.getValue().then((v) => live && setValue(v));
    const unwatch = item.watch((v) => setValue(v));
    return () => {
      live = false;
      unwatch();
    };
  }, [item]);
  const set = useCallback(async (v: T) => {
    setValue(v);
    await item.setValue(v);
  }, [item]);
  return [value, set];
}

/** A Dexie query as React state, re-run whenever the data it read changes (and when deps change). */
export function useLive<T>(query: () => Promise<T>, initial: T, deps: unknown[] = []): T {
  const [v, setV] = useState<T>(initial);
  useEffect(() => {
    const sub = liveQuery(query).subscribe({ next: setV });
    return () => sub.unsubscribe();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return v;
}

/** Saves a blob as a download, through a temporary object URL. */
export function saveBlob(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** An object URL for PDF bytes, revoked when the bytes change or the component unmounts. */
export function usePdfUrl(pdf: Uint8Array | null | undefined): string | null {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!pdf) return setUrl(null);
    const u = URL.createObjectURL(new Blob([pdf as BlobPart], { type: 'application/pdf' }));
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [pdf]);
  return url;
}
