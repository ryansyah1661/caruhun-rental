"use client";

import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import type { User } from "@/lib/auth";

const USER_CACHE_KEY = "caruhun_user_cache";

export function useMe() {
  return useQuery<User | null>({
    queryKey: ["me"],
    queryFn: async () => {
      try {
        const res = await api.get<User>("/me");
        if (typeof window !== "undefined" && res.data) {
          localStorage.setItem(USER_CACHE_KEY, JSON.stringify(res.data));
        }
        return res.data;
      } catch (err: any) {
        // Jika offline / error jaringan (bukan 401), pakai user dari cache lokal agar tetap bisa buka admin offline
        if (typeof window !== "undefined" && (!navigator.onLine || !err?.response)) {
          const cached = localStorage.getItem(USER_CACHE_KEY);
          if (cached) {
            return JSON.parse(cached) as User;
          }
        }
        throw err;
      }
    },
    initialData: () => {
      if (typeof window !== "undefined") {
        const cached = localStorage.getItem(USER_CACHE_KEY);
        if (cached) {
          try {
            return JSON.parse(cached) as User;
          } catch {
            return undefined;
          }
        }
      }
      return undefined;
    },
    retry: false,
    staleTime: 5 * 60 * 1000,
  });
}
