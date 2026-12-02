import axios from "axios";
import { buildApiCacheKey, getApiCache, isNetworkOfflineError, saveApiCache } from "@/lib/offline-db";

export const TOKEN_KEY = "rental_token";

export const api = axios.create({
  baseURL: process.env.NEXT_PUBLIC_API_URL,
  headers: { Accept: "application/json" },
});

api.interceptors.request.use((config) => {
  if (typeof window !== "undefined") {
    const token = localStorage.getItem(TOKEN_KEY);
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
      // Sinkronkan cookie secara otomatis jika belum ada (default 7 hari / 604800s agar aman untuk mode offline)
      if (!document.cookie.includes(`${TOKEN_KEY}=`)) {
        document.cookie = `${TOKEN_KEY}=${token}; path=/; max-age=604800; SameSite=Lax`;
      }
    }
  }
  return config;
});

api.interceptors.response.use(
  (res) => {
    if (typeof window !== "undefined" && res.config?.method?.toLowerCase() === "get") {
      const key = buildApiCacheKey(res.config.url, res.config.params);
      void saveApiCache(key, res.data);
    }
    return res;
  },
  async (err) => {
    if (err.response?.status === 401 && typeof window !== "undefined") {
      localStorage.removeItem(TOKEN_KEY);
      document.cookie = `${TOKEN_KEY}=; path=/; max-age=0;`;
      if (!window.location.pathname.startsWith("/login")) {
        window.location.href = "/login";
      }
      return Promise.reject(err);
    }

    // Fallback ke cache lokal Dexie saat mode offline untuk semua request GET
    if (
      typeof window !== "undefined" &&
      err.config?.method?.toLowerCase() === "get" &&
      isNetworkOfflineError(err)
    ) {
      const key = buildApiCacheKey(err.config.url, err.config.params);
      const cached = await getApiCache(key);
      if (cached !== null) {
        return {
          data: cached,
          status: 200,
          statusText: "OK (Offline Cache)",
          headers: {},
          config: err.config,
        };
      }
    }

    return Promise.reject(err);
  },
);
