"use client";

import React, { useEffect, useState, useCallback } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { useQueryClient } from "@tanstack/react-query";
import { offlineDb, syncOfflineQueue } from "@/lib/offline-db";

export default function PwaOfflineManager() {
  const qc = useQueryClient();
  const [isOnline, setIsOnline] = useState<boolean>(true);
  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);
  const [installPrompt, setInstallPrompt] = useState<any>(null);

  const pendingCount = useLiveQuery(() => offlineDb.outbox.count(), [], 0);

  const runSync = useCallback(async () => {
    if (isSyncing || (typeof navigator !== "undefined" && !navigator.onLine)) return;
    const count = await offlineDb.outbox.count();
    if (count === 0) return;

    setIsSyncing(true);
    try {
      const { syncedCount } = await syncOfflineQueue();
      if (syncedCount > 0) {
        qc.invalidateQueries({ queryKey: ["admin"] });
        setSyncNotice(`${syncedCount} data offline berhasil dikirim ke server.`);
        setTimeout(() => setSyncNotice(null), 4000);
      }
    } finally {
      setIsSyncing(false);
    }
  }, [isSyncing, qc]);

  useEffect(() => {
    if (typeof window === "undefined") return;

    setIsOnline(navigator.onLine);

    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }

    const handleOnline = () => {
      setIsOnline(true);
      runSync();
    };
    const handleOffline = () => {
      setIsOnline(false);
    };
    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e);
    };

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt);

    // Cek antrean saat pertama kali buka halaman dalam keadaan online
    if (navigator.onLine) {
      runSync();
    }

    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
      window.removeEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
    };
  }, [runSync]);

  const handleInstallApp = async () => {
    if (!installPrompt) return;
    installPrompt.prompt();
    const choice = await installPrompt.userChoice;
    if (choice?.outcome === "accepted") {
      setInstallPrompt(null);
    }
  };

  return (
    <div className="flex items-center gap-2">
      {/* Notifikasi singkat setelah auto-sync berhasil */}
      {syncNotice && (
        <div className="fixed bottom-5 right-5 z-50 px-4 py-3 rounded-xl bg-emerald-600 text-white text-xs font-bold shadow-xl flex items-center gap-2">
          <span className="material-symbols-outlined text-[18px]">cloud_done</span>
          <span>{syncNotice}</span>
        </div>
      )}

      {/* Tombol Install Aplikasi (Mode APK) jika browser mendukung */}
      {installPrompt && (
        <button
          type="button"
          onClick={handleInstallApp}
          className="px-2.5 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-800 text-[11px] font-extrabold flex items-center gap-1 cursor-pointer transition-colors">
          <span className="material-symbols-outlined text-[15px]">install_mobile</span>
          <span className="hidden md:inline">Install App</span>
        </button>
      )}

      {/* Indikator Antrean Offline */}
      {pendingCount > 0 && (
        <button
          type="button"
          onClick={runSync}
          disabled={!isOnline || isSyncing}
          className="px-2.5 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-60 text-white text-[11px] font-extrabold flex items-center gap-1.5 cursor-pointer transition-colors">
          <span className={`material-symbols-outlined text-[15px] ${isSyncing ? "animate-spin" : ""}`}>
            sync
          </span>
          <span>{isSyncing ? "Mengirim..." : `${pendingCount} Antrean`}</span>
        </button>
      )}

      {/* Indikator Status Koneksi */}
      <span
        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold border ${
          isOnline
            ? "bg-emerald-50 text-emerald-700 border-emerald-200"
            : "bg-rose-50 text-rose-700 border-rose-200"
        }`}>
        <span className={`w-2 h-2 rounded-full ${isOnline ? "bg-emerald-500" : "bg-rose-500 animate-pulse"}`} />
        <span className="hidden sm:inline">{isOnline ? "Online" : "Mode Offline"}</span>
      </span>
    </div>
  );
}
