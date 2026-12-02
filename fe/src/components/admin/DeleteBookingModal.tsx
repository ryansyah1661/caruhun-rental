"use client";

import React, { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";

export interface DeleteBookingTarget {
  id: string;
  title: string;
  subtitle?: string;
}

export default function DeleteBookingModal({
  target,
  onClose,
  onDeleted,
}: {
  target: DeleteBookingTarget | null;
  onClose: () => void;
  onDeleted?: (id: string) => void;
}) {
  const qc = useQueryClient();
  const [isDeleting, setIsDeleting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!target) return null;

  const handleConfirm = async () => {
    setIsDeleting(true);
    setErrorMsg(null);
    try {
      await api.delete(`/admin/bookings/${target.id}`);
      qc.invalidateQueries({ queryKey: ["admin"] });
      onDeleted?.(target.id);
      onClose();
    } catch (err: any) {
      setErrorMsg(err?.response?.data?.message || "Gagal menghapus data.");
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
      <div className="bg-white rounded-3xl max-w-sm w-full p-6 shadow-2xl border border-slate-100 space-y-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-rose-100 text-rose-600 flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined">delete_forever</span>
          </div>
          <div>
            <h3 className="font-extrabold text-sm text-slate-900">Hapus Data Ini?</h3>
            <p className="text-xs font-bold text-slate-700 mt-0.5">{target.title}</p>
            {target.subtitle && <p className="text-[11px] text-slate-500">{target.subtitle}</p>}
          </div>
        </div>

        {errorMsg && (
          <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold">
            {errorMsg}
          </div>
        )}

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer">
            Batal
          </button>
          <button
            type="button"
            disabled={isDeleting}
            onClick={handleConfirm}
            className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold cursor-pointer disabled:opacity-50">
            {isDeleting ? "Menghapus..." : "Ya, Hapus"}
          </button>
        </div>
      </div>
    </div>
  );
}
