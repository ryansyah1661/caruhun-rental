"use client";

import React, { useState, useMemo } from "react";
import Link from "next/link";
import { useDashboard, DashboardVehicle, DashboardRentalHistoryItem } from "@/lib/use-dashboard";
import { useMe } from "@/lib/use-me";
import DeleteBookingModal, { DeleteBookingTarget } from "@/components/admin/DeleteBookingModal";

const MONTH_NAMES = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
];

function getTodayIso(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function formatRupiah(amount: number): string {
  return "Rp " + Number(amount || 0).toLocaleString("id-ID");
}

function formatWaLink(phone: string, item: DashboardRentalHistoryItem): string {
  let clean = (phone || "").replace(/\D/g, "");
  if (clean.startsWith("0")) {
    clean = "62" + clean.slice(1);
  }
  const text = encodeURIComponent(
    `Halo Kak ${item.renterName}, kami dari Caruhun Trans ingin menginformasikan rincian sewa unit ${item.unitName} (${item.nopol}) tanggal ${item.date}.\n\nTotal Tagihan: ${formatRupiah(item.totalAmount)}\nSudah Dibayar: ${formatRupiah(item.paidAmount)}\nSisa Tunggakan: ${formatRupiah(item.remainingAmount)}\n\nMohon konfirmasinya ya Kak. Terima kasih.`
  );
  return `https://wa.me/${clean}?text=${text}`;
}

export default function Dashboard() {
  const todayIso = useMemo(() => getTodayIso(), []);
  const now = useMemo(() => new Date(), []);

  const [selectedDate, setSelectedDate] = useState<string>(todayIso);
  const [selectedMonth, setSelectedMonth] = useState<number>(now.getMonth() + 1);
  const [selectedYear, setSelectedYear] = useState<number>(now.getFullYear());

  const { data, isLoading } = useDashboard(selectedDate, selectedMonth, selectedYear);
  const { data: user } = useMe();

  const [activeTab, setActiveTab] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [detailItem, setDetailItem] = useState<DashboardRentalHistoryItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<DeleteBookingTarget | null>(null);

  const fleetData: DashboardVehicle[] = useMemo(() => data?.vehicles || [], [data?.vehicles]);
  const overdueAlerts = useMemo(() => data?.overdueAlerts || [], [data?.overdueAlerts]);
  const rentalHistory: DashboardRentalHistoryItem[] = useMemo(() => data?.rentalHistory || [], [data?.rentalHistory]);

  const kpi = data?.kpi || {
    total: 0,
    available: 0,
    booked: 0,
    rented: 0,
    maintenance: 0,
  };

  const filteredFleet = useMemo(() => {
    return fleetData.filter((item) => {
      const matchesTab = activeTab === "all" || item.status === activeTab;
      const fullSearchString = `${item.nopol} ${item.name} ${item.category}`.toLowerCase();
      const matchesSearch = fullSearchString.includes(searchQuery.toLowerCase());
      return matchesTab && matchesSearch;
    });
  }, [fleetData, activeTab, searchQuery]);

  const selectedDateFormatted = useMemo(() => {
    const parsed = new Date(`${selectedDate}T00:00:00`);
    return new Intl.DateTimeFormat("id-ID", {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
    }).format(parsed);
  }, [selectedDate]);

  const greeting = useMemo(() => {
    const hour = new Date().getHours();
    if (hour < 11) return "Selamat Pagi";
    if (hour < 15) return "Selamat Siang";
    if (hour < 18) return "Selamat Sore";
    return "Selamat Malam";
  }, []);

  const yearOptions = useMemo(() => {
    const current = now.getFullYear();
    return [current - 2, current - 1, current, current + 1];
  }, [now]);

  const handleExportExcel = () => {
    const monthLabel = `${MONTH_NAMES[selectedMonth - 1]} ${selectedYear}`;
    const rowsHtml = rentalHistory
      .map(
        (r) => `
      <tr>
        <td>${r.date}</td>
        <td>${r.unitName} (${r.nopol})</td>
        <td>${r.renterName}</td>
        <td>${r.customerCategory}</td>
        <td>${r.serviceType}</td>
        <td>${r.paymentStatus}</td>
        <td>${r.totalAmount}</td>
        <td>${r.paidAmount}</td>
        <td>${r.remainingAmount}</td>
      </tr>`
      )
      .join("");

    const html = `
      <html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40">
      <head><meta charset="UTF-8" /></head>
      <body>
        <h3>Laporan Riwayat Sewa Caruhun Trans - ${monthLabel}</h3>
        <table border="1">
          <thead>
            <tr>
              <th>Tanggal</th>
              <th>Mobil</th>
              <th>Penyewa</th>
              <th>Kategori Penyewa</th>
              <th>Jenis Layanan</th>
              <th>Status Pembayaran</th>
              <th>Total Tagihan</th>
              <th>Sudah Dibayar</th>
              <th>Sisa Tunggakan</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>
      </body>
      </html>`;

    const blob = new Blob(["\uFEFF" + html], { type: "application/vnd.ms-excel;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `riwayat-sewa-${selectedYear}-${String(selectedMonth).padStart(2, "0")}.xls`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportPdf = () => {
    const monthLabel = `${MONTH_NAMES[selectedMonth - 1]} ${selectedYear}`;
    const rowsHtml = rentalHistory
      .map(
        (r) => `
      <tr>
        <td>${r.date}</td>
        <td><strong>${r.unitName}</strong><br/><span style="color:#64748b;font-size:11px;">${r.nopol}</span></td>
        <td>${r.renterName}</td>
        <td>${r.customerCategory}</td>
        <td>${r.serviceType}</td>
        <td>
          <strong>${r.paymentStatus}</strong>
          ${r.paymentStatus === "Belum Lunas" ? `<br/><span style="color:#b91c1c;font-size:11px;">Sisa: ${formatRupiah(r.remainingAmount)}</span>` : ""}
        </td>
        <td style="text-align:right;">${formatRupiah(r.totalAmount)}</td>
      </tr>`
      )
      .join("");

    const win = window.open("", "_blank", "width=960,height=720");
    if (!win) return;
    win.document.write(`
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="UTF-8" />
        <title>Laporan Riwayat Sewa - ${monthLabel}</title>
        <style>
          body { font-family: Arial, sans-serif; padding: 24px; color: #0f172a; }
          h2 { margin: 0 0 4px 0; font-size: 18px; }
          p { margin: 0 0 16px 0; color: #475569; font-size: 12px; }
          table { width: 100%; border-collapse: collapse; font-size: 12px; }
          th, td { border: 1px solid #cbd5e1; padding: 8px 10px; text-align: left; }
          th { background: #f8fafc; font-weight: bold; }
          @media print { body { padding: 0; } }
        </style>
      </head>
      <body>
        <h2>Laporan Riwayat Sewa — Caruhun Trans</h2>
        <p>Periode: ${monthLabel} &bull; Total Transaksi: ${rentalHistory.length}</p>
        <table>
          <thead>
            <tr>
              <th>Tanggal</th>
              <th>Mobil</th>
              <th>Penyewa</th>
              <th>Kategori</th>
              <th>Layanan</th>
              <th>Status Pembayaran</th>
              <th style="text-align:right;">Total Tagihan</th>
            </tr>
          </thead>
          <tbody>${rowsHtml || '<tr><td colspan="7" style="text-align:center;">Tidak ada data riwayat sewa pada periode ini.</td></tr>'}</tbody>
        </table>
        <script>window.onload = function() { window.print(); };</script>
      </body>
      </html>
    `);
    win.document.close();
  };

  if (isLoading) {
    return <DashboardSkeleton />;
  }

  return (
    <div className="w-full font-body-md text-slate-800 antialiased bg-slate-50/50 min-h-screen">
      <div className="flex flex-col w-full px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        {/* Header Utama + Filter Tanggal Harian */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-white p-6 rounded-2xl border border-slate-200/80 shadow-2xs">
          <div className="flex flex-col">
            <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
              {greeting}, {user?.name || "Admin"}
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 mt-1.5 flex flex-wrap items-center gap-2">
              <span>Ringkasan Operasional Harian:</span>
              <span className="font-bold text-slate-800">{selectedDateFormatted}</span>
              {selectedDate === todayIso && (
                <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-bold">
                  Hari Ini
                </span>
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 self-start lg:self-auto">
            {/* Filter Tanggal Fokus Harian */}
            <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1.5">
              <span className="material-symbols-outlined text-[16px] text-slate-500">calendar_today</span>
              <input
                type="date"
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value || todayIso)}
                className="bg-transparent text-xs font-bold text-slate-800 focus:outline-none cursor-pointer"
                aria-label="Filter tanggal operasional"
              />
              {selectedDate !== todayIso && (
                <button
                  type="button"
                  onClick={() => setSelectedDate(todayIso)}
                  className="ml-1 px-2 py-0.5 rounded-lg bg-amber-100 text-amber-800 text-[11px] font-bold hover:bg-amber-200 cursor-pointer">
                  Hari Ini
                </button>
              )}
            </div>

            <Link
              href="/admin/bookings"
              className="px-4 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs flex items-center gap-2 shadow-sm transition-all active:scale-95 cursor-pointer">
              <span className="material-symbols-outlined text-[18px]">add_circle</span>
              <span>Booking Baru</span>
            </Link>
            <Link
              href="/admin/departures"
              className="px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs flex items-center gap-2 shadow-sm transition-all active:scale-95 cursor-pointer">
              <span className="material-symbols-outlined text-[18px]">fact_check</span>
              <span>Keberangkatan</span>
            </Link>
          </div>
        </div>

        {/* Notifikasi Armada Terlambat */}
        {overdueAlerts.length > 0 && (
          <div className="bg-rose-50 border border-rose-200 rounded-2xl p-4 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <span className="material-symbols-outlined text-rose-600 text-2xl">warning</span>
              <div>
                <h4 className="font-bold text-sm text-rose-900">Perhatian: Ada Armada Melewati Batas Sewa</h4>
                <p className="text-xs text-rose-700">
                  {overdueAlerts.length} unit rental belum dikembalikan sesuai jadwal.
                </p>
              </div>
            </div>
            <Link
              href="/admin/arrivals"
              className="px-3 py-1.5 rounded-xl bg-rose-600 text-white font-bold text-xs hover:bg-rose-700 transition-colors shrink-0">
              Cek Kedatangan
            </Link>
          </div>
        )}

        {/* Urutan Kartu Status Armada (1) Tersedia, (2) Akan Dipesan, (3) Sedang Disewa, (4) Perawatan / Bengkel */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4">
          <StatCard
            title="Tersedia (Ready)"
            subtitle="Siap jalan hari ini"
            value={kpi.available}
            icon="check_circle"
            color="emerald"
            active={activeTab === "Tersedia"}
            onClick={() => setActiveTab((prev) => (prev === "Tersedia" ? "all" : "Tersedia"))}
          />
          <StatCard
            title="Akan Dipesan (Booking)"
            subtitle="Reminder unit disiapkan"
            value={kpi.booked}
            icon="schedule"
            color="amber"
            active={activeTab === "Dipesan"}
            onClick={() => setActiveTab((prev) => (prev === "Dipesan" ? "all" : "Dipesan"))}
          />
          <StatCard
            title="Sedang Disewa (Jalan)"
            subtitle="Aktif di pelanggan"
            value={kpi.rented}
            icon="key"
            color="sky"
            active={activeTab === "Disewa"}
            onClick={() => setActiveTab((prev) => (prev === "Disewa" ? "all" : "Disewa"))}
          />
          <StatCard
            title="Perawatan / Bengkel"
            subtitle="Unit servis / maintenance"
            value={kpi.maintenance}
            icon="build"
            color="rose"
            active={activeTab === "Servis"}
            onClick={() => setActiveTab((prev) => (prev === "Servis" ? "all" : "Servis"))}
          />
        </div>

        {/* Tabel Riwayat Sewa (Default 1 Bulan Berjalan, Tanpa Kode Booking) */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-2xs space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-100 pb-4">
            <div>
              <h2 className="text-base font-extrabold text-slate-900">Riwayat Sewa Bulanan</h2>
              <p className="text-xs text-slate-500">
                Periode {MONTH_NAMES[selectedMonth - 1]} {selectedYear} &bull; Diurutkan dari tanggal terbaru ke terlama.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(Number(e.target.value))}
                className="h-9 px-3 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold text-slate-700 focus:outline-none focus:border-amber-600 cursor-pointer"
                aria-label="Pilih bulan riwayat sewa">
                {MONTH_NAMES.map((mName, idx) => (
                  <option key={mName} value={idx + 1}>
                    {mName}
                  </option>
                ))}
              </select>

              <select
                value={selectedYear}
                onChange={(e) => setSelectedYear(Number(e.target.value))}
                className="h-9 px-3 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold text-slate-700 focus:outline-none focus:border-amber-600 cursor-pointer"
                aria-label="Pilih tahun riwayat sewa">
                {yearOptions.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={handleExportExcel}
                className="h-9 px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-2xs transition-colors cursor-pointer">
                <span className="material-symbols-outlined text-[16px]">table_view</span>
                <span>Export Excel</span>
              </button>

              <button
                type="button"
                onClick={handleExportPdf}
                className="h-9 px-3.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-2xs transition-colors cursor-pointer">
                <span className="material-symbols-outlined text-[16px]">picture_as_pdf</span>
                <span>Export PDF</span>
              </button>
            </div>
          </div>

          <div className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full text-left border-collapse text-xs divide-y divide-slate-200">
              <thead className="bg-slate-50 text-slate-600 font-bold uppercase h-11">
                <tr className="divide-x divide-slate-200">
                  <th className="px-4 py-3">Tanggal</th>
                  <th className="px-4 py-3">Mobil</th>
                  <th className="px-4 py-3">Penyewa</th>
                  <th className="px-4 py-3 text-center">Kategori Penyewa</th>
                  <th className="px-4 py-3 text-center">Jenis Layanan</th>
                  <th className="px-4 py-3 text-center">Status Pembayaran</th>
                  <th className="px-4 py-3 text-center">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-slate-700">
                {rentalHistory.length > 0 ? (
                  rentalHistory.map((item) => (
                    <tr key={item.id} className="hover:bg-slate-50/80 transition-colors divide-x divide-slate-200">
                      <td className="px-4 py-3.5 font-semibold whitespace-nowrap text-slate-800">{item.date}</td>
                      <td className="px-4 py-3.5">
                        <div className="font-bold text-slate-900">{item.unitName}</div>
                        <div className="font-mono text-[11px] text-slate-500">{item.nopol}</div>
                      </td>
                      <td className="px-4 py-3.5 font-semibold text-slate-800">{item.renterName}</td>
                      <td className="px-4 py-3.5 text-center">
                        <span
                          className={`inline-flex px-2.5 py-1 rounded-full text-[11px] font-bold border ${
                            item.customerCategory === "RTR"
                              ? "bg-emerald-900 text-white border-emerald-950"
                              : "bg-amber-50 text-amber-800 border-amber-200"
                          }`}>
                          {item.customerCategory === "RTR" ? "RTR (Rent to Rent)" : "CTN (Customer)"}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-center">
                        <span className="inline-flex px-2.5 py-1 rounded-full text-[11px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
                          {item.serviceType === "LK" ? "LK (Lepas Kunci)" : item.serviceType}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-center">
                        <div className="flex flex-col items-center gap-1">
                          <span
                            className={`inline-flex px-2.5 py-1 rounded-full text-[11px] font-bold border ${
                              item.paymentStatus === "Lunas"
                                ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                : "bg-rose-50 text-rose-700 border-rose-200"
                            }`}>
                            {item.paymentStatus}
                          </span>
                          {item.paymentStatus === "Belum Lunas" && (
                            <div className="text-[10px] text-rose-700 font-semibold leading-tight">
                              <div>Tagihan: {formatRupiah(item.totalAmount)}</div>
                              <div className="font-extrabold">Sisa: {formatRupiah(item.remainingAmount)}</div>
                            </div>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex items-center justify-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setDetailItem(item)}
                            className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold cursor-pointer transition-colors">
                            Rincian
                          </button>
                          {item.paymentStatus === "Belum Lunas" && item.renterPhone && (
                            <a
                              href={formatWaLink(item.renterPhone, item)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold flex items-center gap-1 transition-colors">
                              <span className="material-symbols-outlined text-[14px]">chat</span>
                              <span>Hubungi</span>
                            </a>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              setDeleteTarget({
                                id: item.id,
                                title: `${item.unitName} (${item.nopol})`,
                                subtitle: `${item.date} • ${item.renterName}`,
                              })
                            }
                            className="px-2.5 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-[11px] font-bold cursor-pointer transition-colors">
                            Hapus
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                      Belum ada riwayat sewa pada bulan {MONTH_NAMES[selectedMonth - 1]} {selectedYear}.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Tabel Status Armada Harian */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-2xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-4">
            <div>
              <h2 className="text-base font-extrabold text-slate-900">
                Status Armada Tanggal {selectedDateFormatted}
              </h2>
              <p className="text-xs text-slate-500">
                {activeTab === "all"
                  ? "Menampilkan seluruh armada sesuai status tanggal terpilih."
                  : `Filter aktif: ${activeTab}`}
              </p>
            </div>
            <div className="flex items-center gap-2 w-full sm:w-auto">
              {activeTab !== "all" && (
                <button
                  type="button"
                  onClick={() => setActiveTab("all")}
                  className="px-3 h-10 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer shrink-0">
                  Semua ({kpi.total})
                </button>
              )}
              <input
                type="text"
                placeholder="Cari armada atau plat nomor..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full sm:w-64 h-10 px-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-medium focus:outline-none focus:border-amber-600"
              />
            </div>
          </div>

          <div className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full text-left border-collapse text-xs divide-y divide-slate-200">
              <thead className="bg-slate-50 text-slate-600 font-bold uppercase h-11">
                <tr className="divide-x divide-slate-200">
                  <th className="px-4 py-3 text-center">Kendaraan</th>
                  <th className="px-4 py-3 text-center">Plat Nomor</th>
                  <th className="px-4 py-3 text-center">Kategori & Transmisi</th>
                  <th className="px-4 py-3 text-center">Kilometer</th>
                  <th className="px-4 py-3 text-center">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-slate-700">
                {filteredFleet.length > 0 ? (
                  filteredFleet.map((v) => (
                    <tr key={v.id} className="hover:bg-slate-50/80 transition-colors divide-x divide-slate-200">
                      <td className="px-4 py-3.5 font-bold text-slate-900">{v.name}</td>
                      <td className="px-4 py-3.5 font-mono text-slate-500">{v.nopol}</td>
                      <td className="px-4 py-3.5">
                        {v.category} &bull; {v.transmission}
                      </td>
                      <td className="px-4 py-3.5 font-semibold">{v.odometer}</td>
                      <td className="px-4 py-3.5">
                        <div className="flex justify-center">
                          <span
                            className={`px-2.5 py-1 rounded-full text-[11px] font-bold border ${
                              v.status === "Tersedia"
                                ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                : v.status === "Disewa"
                                  ? "bg-sky-50 text-sky-700 border-sky-200"
                                  : v.status === "Dipesan"
                                    ? "bg-amber-50 text-amber-700 border-amber-200"
                                    : "bg-rose-50 text-rose-700 border-rose-200"
                            }`}>
                            {v.status}
                          </span>
                        </div>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-slate-400">
                      Tidak ada armada yang sesuai filter.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Modal Rincian Pembayaran & Kontak Penyewa */}
      {detailItem && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-extrabold text-slate-900">Rincian Sewa & Tagihan</h3>
                <p className="text-xs text-slate-500">
                  {detailItem.unitName} ({detailItem.nopol})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDetailItem(null)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer">
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>

            <div className="space-y-2.5 text-xs">
              <div className="flex justify-between py-1 border-b border-slate-100">
                <span className="text-slate-500">Tanggal Sewa</span>
                <span className="font-bold text-slate-800">
                  {detailItem.date} &ndash; {detailItem.endDate}
                </span>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-100">
                <span className="text-slate-500">Penyewa</span>
                <span className="font-bold text-slate-800">{detailItem.renterName}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-100">
                <span className="text-slate-500">Kategori / Layanan</span>
                <span className="font-bold text-slate-800">
                  {detailItem.customerCategory} &bull; {detailItem.serviceType}
                </span>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-100">
                <span className="text-slate-500">Total Tagihan</span>
                <span className="font-bold text-slate-900">{formatRupiah(detailItem.totalAmount)}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-100">
                <span className="text-slate-500">Sudah Dibayar</span>
                <span className="font-bold text-emerald-700">{formatRupiah(detailItem.paidAmount)}</span>
              </div>
              <div className="flex justify-between py-2 px-3 rounded-xl bg-slate-50 border border-slate-200">
                <span className="font-bold text-slate-700">Sisa Tunggakan</span>
                <span
                  className={`font-extrabold ${
                    detailItem.remainingAmount > 0 ? "text-rose-600" : "text-emerald-700"
                  }`}>
                  {formatRupiah(detailItem.remainingAmount)}
                </span>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <Link
                href={`/admin/invoices?bookingId=${detailItem.id}`}
                className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold flex items-center gap-1.5">
                <span className="material-symbols-outlined text-[16px]">receipt_long</span>
                <span>Invoice / Nota</span>
              </Link>
              {detailItem.renterPhone && (
                <a
                  href={formatWaLink(detailItem.renterPhone, detailItem)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-[16px]">chat</span>
                  <span>Hubungi via WhatsApp</span>
                </a>
              )}
              <button
                type="button"
                onClick={() => setDetailItem(null)}
                className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer">
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}
      <DeleteBookingModal target={deleteTarget} onClose={() => setDeleteTarget(null)} />
    </div>
  );
}

function StatCard({
  title,
  subtitle,
  value,
  icon,
  color,
  active,
  onClick,
}: {
  title: string;
  subtitle: string;
  value: number;
  icon: string;
  color: string;
  active?: boolean;
  onClick?: () => void;
}) {
  const colorMap: Record<string, string> = {
    emerald: "bg-emerald-50 text-emerald-700 border-emerald-200",
    amber: "bg-amber-50 text-amber-700 border-amber-200",
    sky: "bg-sky-50 text-sky-700 border-sky-200",
    rose: "bg-rose-50 text-rose-700 border-rose-200",
  };

  return (
    <button
      type="button"
      onClick={onClick}
      className={`p-4 rounded-2xl border text-left transition-all cursor-pointer ${colorMap[color]} ${
        active ? "ring-2 ring-slate-900 shadow-md" : "shadow-2xs hover:shadow-sm"
      } space-y-1.5`}>
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-extrabold text-slate-800">{title}</span>
        <span className="material-symbols-outlined text-[20px] shrink-0">{icon}</span>
      </div>
      <div className="text-2xl font-extrabold text-slate-900">{value}</div>
      <div className="text-[11px] font-medium text-slate-500">{subtitle}</div>
    </button>
  );
}

function DashboardSkeleton() {
  return (
    <div className="w-full min-h-screen p-6 lg:p-8 space-y-6 animate-pulse bg-slate-50/50">
      <div className="h-24 bg-white rounded-2xl border border-slate-200" />
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="h-24 bg-white rounded-2xl border border-slate-200" />
        ))}
      </div>
      <div className="h-96 bg-white rounded-2xl border border-slate-200" />
    </div>
  );
}
