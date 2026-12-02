import Dexie, { type Table } from "dexie";
import { api } from "@/lib/api";

export interface OfflineOutboxItem {
  id?: number;
  type: "booking" | "departure" | "arrival";
  title: string;
  endpoint: string;
  method: "POST" | "PUT";
  payload: Record<string, any>;
  isMultipart?: boolean;
  createdAt: string;
  error?: string | null;
}

export interface OfflineCacheItem {
  key: string;
  data: any;
  updatedAt: string;
}

class CaruhunOfflineDB extends Dexie {
  outbox!: Table<OfflineOutboxItem, number>;
  cache!: Table<OfflineCacheItem, string>;

  constructor() {
    super("caruhun_offline_db");
    this.version(1).stores({
      outbox: "++id, type, createdAt",
    });
    this.version(2).stores({
      outbox: "++id, type, createdAt",
      cache: "key, updatedAt",
    });
  }
}

export const offlineDb = new CaruhunOfflineDB();

export function buildApiCacheKey(url?: string, params?: Record<string, any>): string {
  const cleanUrl = url || "";
  if (!params || Object.keys(params).length === 0) return cleanUrl;
  const qs = Object.keys(params)
    .sort()
    .filter((k) => params[k] !== undefined && params[k] !== null && params[k] !== "")
    .map((k) => `${k}=${encodeURIComponent(String(params[k]))}`)
    .join("&");
  return qs ? `${cleanUrl}?${qs}` : cleanUrl;
}

export async function saveApiCache(key: string, data: any): Promise<void> {
  try {
    await offlineDb.cache.put({
      key,
      data,
      updatedAt: new Date().toISOString(),
    });
  } catch {
    // Abaikan jika storage penuh / mode private
  }
}

export async function getApiCache(key: string): Promise<any | null> {
  try {
    const row = await offlineDb.cache.get(key);
    return row ? row.data : null;
  } catch {
    return null;
  }
}

export function isNetworkOfflineError(err: any): boolean {
  if (typeof navigator !== "undefined" && !navigator.onLine) return true;
  // Axios network/timeout error tanpa response HTTP dari server
  if (err && !err.response) return true;
  return false;
}

export async function enqueueOfflineRequest(item: Omit<OfflineOutboxItem, "id" | "createdAt" | "error">) {
  return offlineDb.outbox.add({
    ...item,
    createdAt: new Date().toISOString(),
    error: null,
  });
}

export async function syncOfflineQueue(): Promise<{ syncedCount: number; failedCount: number }> {
  if (typeof navigator !== "undefined" && !navigator.onLine) {
    return { syncedCount: 0, failedCount: 0 };
  }

  const items = await offlineDb.outbox.orderBy("id").toArray();
  let syncedCount = 0;
  let failedCount = 0;

  for (const item of items) {
    try {
      if (item.isMultipart) {
        const formData = new FormData();
        for (const [key, val] of Object.entries(item.payload || {})) {
          if (val !== undefined && val !== null) {
            formData.append(key, val as any);
          }
        }
        await api.request({
          url: item.endpoint,
          method: item.method,
          data: formData,
          headers: { "Content-Type": "multipart/form-data" },
        });
      } else {
        await api.request({
          url: item.endpoint,
          method: item.method,
          data: item.payload,
        });
      }

      if (item.id !== undefined) {
        await offlineDb.outbox.delete(item.id);
      }
      syncedCount++;
    } catch (err: any) {
      failedCount++;
      if (isNetworkOfflineError(err)) {
        // Koneksi terputus lagi di tengah sync, hentikan loop dan tunggu online berikutnya
        break;
      }
      if (item.id !== undefined) {
        await offlineDb.outbox.update(item.id, {
          error: err?.response?.data?.message || "Gagal sinkronisasi ke server.",
        });
      }
    }
  }

  return { syncedCount, failedCount };
}
