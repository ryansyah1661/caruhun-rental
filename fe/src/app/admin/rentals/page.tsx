"use client";

import React, { useState, useMemo } from "react";
import Link from "next/link";
import { useRentals } from "@/lib/use-rentals";
import DeleteBookingModal, { DeleteBookingTarget } from "@/components/admin/DeleteBookingModal";

export default function RentalHistoryPage() {
  const { data, isLoading } = useRentals();

  const [filterStatus, setFilterStatus] = useState<string>("Semua");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [deleteTarget, setDeleteTarget] = useState<DeleteBookingTarget | null>(null);

  const rentals = useMemo(() => data?.rentals || [], [data?.rentals]);
  const stats = data?.stats || {
    totalSessions: "0 Sesi",
    activeCount: "0 Unit",
    completedIncome: "Rp 0",
  };

  // Filter logika pencarian & tab status
  const filteredData = useMemo(() => {
    return rentals.filter((item) => {
      const matchStatus = filterStatus === "Semua" || item.status === filterStatus;
      const fullSearch = `${item.bookingCode} ${item.nopol} ${item.unitName} ${item.renterName}`.toLowerCase();
      const matchSearch = fullSearch.includes(searchQuery.toLowerCase());
      return matchStatus && matchSearch;
    });
  }, [rentals, filterStatus, searchQuery]);

  if (isLoading) {
    return <RentalHistorySkeleton />;
  }

  return (
    <div className="w-full font-body-md text-slate-800 antialiased bg-slate-50/50 min-h-screen p-6 lg:p-8 space-y-6">
      {/* ================= HEADER BAR ================= */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-white p-6 rounded-2xl border border-slate-200/80 shadow-2xs">
        <div>
          <div className="flex items-center gap-2 text-xs text-slate-400 mb-1 font-medium">
            <span>Dashboard</span> &rsaquo; <span>Manajemen</span> &rsaquo;{" "}
            <span className="text-slate-800 font-bold">Riwayat Sewa</span>
          </div>
          <h1 className="text-2xl lg:text-3xl font-extrabold text-slate-900 tracking-tight">
            Arsip & Riwayat Penyewaan Armada
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            Rekapitulasi seluruh transaksi rental kendaraan yang sedang berjalan, telah selesai, maupun dibatalkan.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap shrink-0">
          <button
            type="button"
            onClick={() => window.print()}
            className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs flex items-center gap-2 transition-colors cursor-pointer">
            <span className="material-symbols-outlined text-[18px] text-slate-500">download</span>
            <span>Ekspor Laporan (Excel/PDF)</span>
          </button>
        </div>
      </div>

      {/* ================= STATS / METRICS CARDS (DARI DATABASE) ================= */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-2xs flex items-center justify-between">
          <div>
            <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">
              Total Transaksi (Database)
            </span>
            <h3 className="text-2xl font-black text-slate-900 mt-1">{stats.totalSessions}</h3>
          </div>
          <div className="w-12 h-12 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center font-bold">
            <span className="material-symbols-outlined">receipt_long</span>
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-2xs flex items-center justify-between">
          <div>
            <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">Sewa Aktif Berjalan</span>
            <h3 className="text-2xl font-black text-slate-900 mt-1">{stats.activeCount}</h3>
          </div>
          <div className="w-12 h-12 rounded-xl bg-sky-50 text-sky-600 flex items-center justify-center font-bold">
            <span className="material-symbols-outlined">directions_car</span>
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-2xs flex items-center justify-between">
          <div>
            <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">Pendapatan Selesai</span>
            <h3 className="text-2xl font-black text-slate-900 mt-1">{stats.completedIncome}</h3>
          </div>
          <div className="w-12 h-12 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center font-bold">
            <span className="material-symbols-outlined">payments</span>
          </div>
        </div>
      </div>

      {/* ================= MAIN TABLE SECTION ================= */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-2xs space-y-5">
        {/* Filter & Search Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-4">
          <div className="flex items-center gap-1.5 overflow-x-auto text-xs">
            {["Semua", "Aktif", "Selesai", "Dibatalkan"].map((status) => (
              <button
                key={status}
                onClick={() => setFilterStatus(status)}
                className={`px-3.5 py-2 rounded-xl font-bold transition-all cursor-pointer ${
                  filterStatus === status
                    ? "bg-amber-600 text-white shadow-xs"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}>
                {status}
              </button>
            ))}
          </div>

          <div className="w-full sm:w-72">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari kode booking, nopol, atau penyewa..."
              className="w-full h-10 px-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-medium text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-amber-500"
            />
          </div>
        </div>

        {/* Tabel Riwayat Sewa */}
        <div className="overflow-x-auto rounded-xl border border-slate-200">
          <table className="w-full text-left border-collapse text-xs divide-y divide-slate-200">
            <thead>
              <tr className="bg-slate-50 text-slate-600 font-bold uppercase h-11 border-b border-slate-200 divide-x divide-slate-200">
                <th className="px-4 py-3 text-center">Kode Booking</th>
                <th className="px-4 py-3 text-center">Kendaraan</th>
                <th className="px-4 py-3 text-center">Penyewa</th>
                <th className="px-4 py-3 text-center">Durasi Sewa</th>
                <th className="px-4 py-3 text-center">Total Biaya</th>
                <th className="px-4 py-3 text-center">Status</th>
                <th className="px-4 py-3 text-center">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-slate-700">
              {filteredData.length > 0 ? (
                filteredData.map((item) => {
                  let statusBadge = "bg-emerald-50 text-emerald-700 border-emerald-200";
                  if (item.status === "Aktif") statusBadge = "bg-sky-50 text-sky-700 border-sky-200";
                  if (item.status === "Dibatalkan") statusBadge = "bg-rose-50 text-rose-700 border-rose-200";

                  const cleanBookingId = item.bookingCode.replace("#", "");

                  return (
                    <tr key={item.id} className="hover:bg-slate-50/80 transition-colors divide-x divide-slate-200">
                      <td className="px-4 py-3.5">
                        <span className="font-mono font-bold text-slate-900">{item.bookingCode}</span>
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="font-bold text-slate-900">{item.unitName}</div>
                        <div className="font-mono text-[11px] text-slate-500 mt-0.5">{item.nopol}</div>
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="font-bold text-slate-900">{item.renterName}</div>
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="font-semibold text-slate-900">{item.duration}</div>
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="font-mono font-bold text-slate-900">{item.totalCost}</div>
                      </td>
                      <td className="px-4 py-3.5">
                        <span
                          className={`px-2.5 py-1 rounded-full border font-bold text-[11px] inline-flex items-center gap-1.5 ${statusBadge}`}>
                          <span className="w-1.5 h-1.5 rounded-full bg-current"></span>
                          {item.status}
                        </span>
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex items-center justify-center gap-1.5">
                          <Link
                            href={`/admin/rentals/${cleanBookingId}`}
                            className="px-3 h-9 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs transition-colors cursor-pointer inline-flex items-center justify-center border border-slate-200/60">
                            Detail
                          </Link>
                          <button
                            type="button"
                            onClick={() =>
                              setDeleteTarget({
                                id: item.id,
                                title: `${item.unitName} (${item.nopol})`,
                                subtitle: `Penyewa: ${item.renterName}`,
                              })
                            }
                            className="px-3 h-9 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-bold text-xs transition-colors cursor-pointer">
                            Hapus
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                    Tidak ada riwayat sewa yang sesuai dengan filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
      <DeleteBookingModal target={deleteTarget} onClose={() => setDeleteTarget(null)} />
    </div>
  );
}

// ----------------------------------------------------------------------
// Skeleton Loading Komponen
// ----------------------------------------------------------------------
function RentalHistorySkeleton() {
  return (
    <div className="w-full font-body-md text-slate-800 antialiased bg-slate-50/50 min-h-screen p-6 lg:p-8 space-y-6 animate-pulse">
      {/* Header Skeleton */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-white p-6 rounded-2xl border border-slate-200/80 shadow-2xs">
        <div className="space-y-2">
          <div className="h-3 bg-slate-100 rounded w-48"></div>
          <div className="h-8 bg-slate-200 rounded-lg w-80"></div>
          <div className="h-4 bg-slate-100 rounded w-96"></div>
        </div>
        <div className="h-10 w-44 bg-slate-100 rounded-xl"></div>
      </div>

      {/* Stats Cards Skeleton */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {[1, 2, 3].map((i) => (
          <div
            key={i}
            className="bg-white p-5 rounded-2xl border border-slate-200/80 flex items-center justify-between">
            <div className="space-y-2">
              <div className="h-3 bg-slate-100 rounded w-32"></div>
              <div className="h-7 bg-slate-200 rounded w-20"></div>
            </div>
            <div className="w-12 h-12 rounded-xl bg-slate-100"></div>
          </div>
        ))}
      </div>

      {/* Table Skeleton */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-6 space-y-4">
        <div className="flex justify-between items-center">
          <div className="h-8 bg-slate-100 rounded-xl w-64"></div>
          <div className="h-10 bg-slate-100 rounded-xl w-72"></div>
        </div>
        <div className="space-y-3 pt-2">
          {[1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="h-14 bg-slate-50 rounded-xl border border-slate-100"></div>
          ))}
        </div>
      </div>
    </div>
  );
}
