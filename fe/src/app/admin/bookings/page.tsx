"use client";

import React, { useState, useMemo, useRef, useEffect } from "react";
import Link from "next/link";
import { useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { useBookings, CalendarBooking, UnitStatus } from "@/lib/use-bookings";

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

function toIsoDate(year: number, monthIndex: number, day: number): string {
  return `${year}-${String(monthIndex + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function formatRupiah(amount: number): string {
  return "Rp " + Number(amount || 0).toLocaleString("id-ID");
}

function normalizeWaPhone(phone: string): string {
  const digits = (phone || "").replace(/\D/g, "");
  if (digits.startsWith("0")) return "62" + digits.slice(1);
  return digits;
}

function buildDefaultWaTemplate(b: CalendarBooking, officialWa: string): string {
  const layanan = b.serviceType === "LK" ? "Lepas Kunci" : b.serviceType;
  const kategori = b.customerCategory === "RTR" ? "Rent to Rent (RTR)" : "Customer Karhun";
  return [
    `Halo Kak ${b.renterName},`,
    `Kami dari Admin Caruhun Trans (${officialWa}) mengonfirmasi jadwal sewa kendaraan Anda:`,
    ``,
    `• Unit / Nopol: ${b.shortNopol} (${b.unitName})`,
    `• Layanan: ${layanan} (${kategori})`,
    `• Mulai: ${b.startDateFull}`,
    `• Selesai: ${b.endDateFull}`,
    `• Durasi: ${b.duration}`,
    `• Total Biaya: ${formatRupiah(b.totalAmount)} (${b.paymentStatus})`,
    ``,
    `Terima kasih telah mempercayakan perjalanan Anda kepada Caruhun Trans.`,
  ].join("\n");
}

export default function BookingCalendarPage() {
  const qc = useQueryClient();
  const now = useMemo(() => new Date(), []);

  const [currentMonth, setCurrentMonth] = useState<number>(now.getMonth());
  const [currentYear, setCurrentYear] = useState<number>(now.getFullYear());

  const { data, isLoading } = useBookings(currentMonth + 1, currentYear);

  // State Modal Ubah Jadwal Booking
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [editingBooking, setEditingBooking] = useState<CalendarBooking | null>(null);
  const [editRenterName, setEditRenterName] = useState("");
  const [editRenterPhone, setEditRenterPhone] = useState("");
  const [editStartDate, setEditStartDate] = useState("");
  const [editStartTime, setEditStartTime] = useState("09:00");
  const [editEndDate, setEditEndDate] = useState("");
  const [editEndTime, setEditEndTime] = useState("09:00");
  const [editStatus, setEditStatus] = useState<UnitStatus>("Dipesan");
  const [editCategory, setEditCategory] = useState<"CTN" | "RTR">("CTN");
  const [isSavingSchedule, setIsSavingSchedule] = useState(false);
  const [scheduleMsg, setScheduleMsg] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [deletingBooking, setDeletingBooking] = useState<CalendarBooking | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // State Modal WhatsApp Gateway
  const [isWaModalOpen, setIsWaModalOpen] = useState(false);
  const [officialWaNumber, setOfficialWaNumber] = useState<string>("6281111882026");
  const [waMessage, setWaMessage] = useState<string>("");
  const [waTargetPhone, setWaTargetPhone] = useState<string>("");
  const [waCopied, setWaCopied] = useState(false);

  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const [tableFilterStatus, setTableFilterStatus] = useState<string>("Semua Status");
  const [isMonthDropdownOpen, setIsMonthDropdownOpen] = useState<boolean>(false);
  const monthDropdownRef = useRef<HTMLDivElement>(null);

  const allBookings = useMemo(() => data?.bookings || [], [data?.bookings]);
  const [activeBooking, setActiveBooking] = useState<CalendarBooking | null>(null);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const saved = localStorage.getItem("caruhun_official_wa");
      if (saved) setOfficialWaNumber(saved);
    }
  }, []);

  useEffect(() => {
    if (!activeBooking && allBookings.length > 0) {
      setActiveBooking(allBookings[0]);
    }
  }, [allBookings, activeBooking]);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (monthDropdownRef.current && !monthDropdownRef.current.contains(event.target as Node)) {
        setIsMonthDropdownOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleOpenWaModal = (booking: CalendarBooking) => {
    setWaTargetPhone(booking.renterPhone || "");
    setWaMessage(buildDefaultWaTemplate(booking, officialWaNumber));
    setWaCopied(false);
    setIsWaModalOpen(true);
  };

  const handleOpenEditModal = (booking: CalendarBooking) => {
    setEditingBooking(booking);
    setEditRenterName(booking.renterName || "");
    setEditRenterPhone(booking.renterPhone || "");
    setEditStatus(booking.status);
    setEditCategory(booking.customerCategory === "RTR" ? "RTR" : "CTN");
    setScheduleMsg(null);
    setEditStartDate(booking.startDate);
    setEditStartTime("09:00");
    setEditEndDate(booking.endDate);
    setEditEndTime("09:00");
    setIsEditModalOpen(true);
  };

  const handleSaveSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingBooking) return;
    setIsSavingSchedule(true);
    setScheduleMsg(null);

    try {
      const startAt = `${editStartDate} ${editStartTime}:00`;
      const endAt = `${editEndDate} ${editEndTime}:00`;

      await api.put(`/admin/bookings/${editingBooking.id}`, {
        start_at: startAt,
        end_at: endAt,
        status: editStatus,
        customer_category: editCategory,
        renter_name: editRenterName,
        renter_phone: editRenterPhone,
      });

      setScheduleMsg({ type: "success", text: "Data booking & jadwal berhasil diperbarui!" });
      qc.invalidateQueries({ queryKey: ["admin", "bookings"] });

      setTimeout(() => {
        setIsEditModalOpen(false);
        setScheduleMsg(null);
      }, 900);
    } catch (err: any) {
      setScheduleMsg({
        type: "error",
        text: err.response?.data?.message || "Gagal mengubah jadwal booking.",
      });
    } finally {
      setIsSavingSchedule(false);
    }
  };

  const handleDeleteBooking = async () => {
    if (!deletingBooking) return;
    setIsDeleting(true);
    try {
      await api.delete(`/admin/bookings/${deletingBooking.id}`);
      if (activeBooking?.id === deletingBooking.id) {
        setActiveBooking(null);
      }
      setDeletingBooking(null);
      qc.invalidateQueries({ queryKey: ["admin"] });
    } finally {
      setIsDeleting(false);
    }
  };

  // Filter Bookings Kalender berdasarkan Kategori Mobil
  const filteredBookings = useMemo(() => {
    return allBookings.filter((b) => {
      return selectedCategory === "all" || (b.category || "").toLowerCase() === selectedCategory.toLowerCase();
    });
  }, [allBookings, selectedCategory]);

  // Susun minggu-minggu kalender (7 kolom: Min..Sab) agar rentang multi-hari menyambung & multi-unit tersusun ke bawah
  const calendarWeeks = useMemo(() => {
    const firstDayOfMonth = new Date(currentYear, currentMonth, 1).getDay(); // 0=Min..6=Sab
    const totalDays = new Date(currentYear, currentMonth + 1, 0).getDate();

    const cells: Array<{ day: number | null; iso: string | null }> = [];
    for (let i = 0; i < firstDayOfMonth; i++) {
      cells.push({ day: null, iso: null });
    }
    for (let d = 1; d <= totalDays; d++) {
      cells.push({ day: d, iso: toIsoDate(currentYear, currentMonth, d) });
    }
    while (cells.length % 7 !== 0) {
      cells.push({ day: null, iso: null });
    }

    const weeks: Array<{
      cells: Array<{ day: number | null; iso: string | null }>;
      bars: Array<{ booking: CalendarBooking; startCol: number; span: number; continuesLeft: boolean; continuesRight: boolean }>;
    }> = [];

    for (let w = 0; w < cells.length; w += 7) {
      const weekCells = cells.slice(w, w + 7);
      const validCells = weekCells.filter((c) => c.iso !== null);
      const weekStartIso = validCells[0]?.iso || "";
      const weekEndIso = validCells[validCells.length - 1]?.iso || "";

      const bars: Array<{
        booking: CalendarBooking;
        startCol: number;
        span: number;
        continuesLeft: boolean;
        continuesRight: boolean;
      }> = [];

      if (weekStartIso && weekEndIso) {
        for (const b of filteredBookings) {
          if (b.endDate < weekStartIso || b.startDate > weekEndIso) continue;

          let startCol = weekCells.findIndex((c) => c.iso === b.startDate);
          let continuesLeft = false;
          if (startCol === -1) {
            startCol = weekCells.findIndex((c) => c.iso !== null);
            continuesLeft = b.startDate < weekStartIso;
          }

          let endCol = weekCells.findIndex((c) => c.iso === b.endDate);
          let continuesRight = false;
          if (endCol === -1) {
            for (let idx = 6; idx >= 0; idx--) {
              if (weekCells[idx].iso !== null) {
                endCol = idx;
                break;
              }
            }
            continuesRight = b.endDate > weekEndIso;
          }

          if (startCol !== -1 && endCol >= startCol) {
            bars.push({
              booking: b,
              startCol,
              span: endCol - startCol + 1,
              continuesLeft,
              continuesRight,
            });
          }
        }
      }

      weeks.push({ cells: weekCells, bars });
    }

    return weeks;
  }, [currentMonth, currentYear, filteredBookings]);

  const tableBookings = useMemo(() => {
    return allBookings.filter((b) => {
      if (tableFilterStatus === "Semua Status") return true;
      return b.status === tableFilterStatus;
    });
  }, [allBookings, tableFilterStatus]);

  const handlePrevMonth = () => {
    if (currentMonth === 0) {
      setCurrentMonth(11);
      setCurrentYear((prev) => prev - 1);
    } else {
      setCurrentMonth((prev) => prev - 1);
    }
  };

  const handleNextMonth = () => {
    if (currentMonth === 11) {
      setCurrentMonth(0);
      setCurrentYear((prev) => prev + 1);
    } else {
      setCurrentMonth((prev) => prev + 1);
    }
  };

  const todayIso = toIsoDate(now.getFullYear(), now.getMonth(), now.getDate());

  if (isLoading) {
    return <BookingsPageSkeleton />;
  }

  return (
    <div className="w-full font-body-md text-slate-800 antialiased bg-slate-50/50 min-h-screen p-6 lg:p-8 space-y-6">
      {/* Header Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-white p-6 rounded-2xl border border-slate-200/80 shadow-2xs">
        <div>
          <div className="flex items-center gap-2 text-xs text-slate-400 mb-1 font-medium">
            <span>Operasional</span> &rsaquo; <span className="text-slate-800 font-bold">Kalender Booking</span>
          </div>
          <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">Kalender & Jadwal Booking Unit</h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Tampilan blok multi-hari menyambung, multi-unit tersusun rapi, dan kode warna Karhun vs RTR.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
          <div className="flex items-center bg-slate-50 rounded-xl p-1 border border-slate-200 text-xs font-semibold">
            {[
              { key: "all", label: "Semua" },
              { key: "mpv", label: "MPV" },
              { key: "city", label: "City Car" },
              { key: "minibus", label: "Minibus" },
            ].map((cat) => (
              <button
                key={cat.key}
                type="button"
                onClick={() => setSelectedCategory(cat.key)}
                className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
                  selectedCategory === cat.key
                    ? "bg-white text-slate-900 font-bold shadow-2xs"
                    : "text-slate-500 hover:text-slate-900"
                }`}>
                {cat.label}
              </button>
            ))}
          </div>

          <Link
            href="/admin/bookings/create"
            className="px-4 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs flex items-center gap-2 shadow-sm transition-all cursor-pointer">
            <span className="material-symbols-outlined text-[18px]">add_circle</span>
            <span>Booking Baru</span>
          </Link>
        </div>
      </div>

      {/* Grid Utama: Kalender di Kiri, Drawer Detail Aktif di Kanan */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Kolom Kalender (8 Kolom) */}
        <div className="xl:col-span-8 bg-white rounded-2xl border border-slate-200/80 p-6 shadow-2xs space-y-5">
          {/* Baris Navigasi Bulan */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
            <div className="flex items-center gap-2 relative" ref={monthDropdownRef}>
              <div className="flex items-center gap-1.5">
                <span className="material-symbols-outlined text-amber-600 text-2xl">calendar_month</span>
                <span className="text-lg font-extrabold text-slate-900 tracking-tight">
                  {MONTH_NAMES[currentMonth]} {currentYear}
                </span>
              </div>

              <button
                type="button"
                onClick={() => setIsMonthDropdownOpen((prev) => !prev)}
                className="w-7 h-7 flex items-center justify-center rounded-lg hover:bg-slate-100 text-slate-500 transition-colors cursor-pointer"
                title="Pilih Bulan & Tahun">
                <span className="material-symbols-outlined text-[18px]">
                  {isMonthDropdownOpen ? "expand_less" : "expand_more"}
                </span>
              </button>

              {isMonthDropdownOpen && (
                <div className="absolute top-10 left-0 w-64 bg-white rounded-2xl shadow-xl border border-slate-200/80 p-3 z-30">
                  <div className="text-[10px] font-extrabold uppercase text-slate-400 tracking-wider px-2 py-1 mb-1">
                    Pilih Bulan Tahun {currentYear}
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {MONTH_NAMES.map((name, idx) => (
                      <button
                        key={name}
                        type="button"
                        onClick={() => {
                          setCurrentMonth(idx);
                          setIsMonthDropdownOpen(false);
                        }}
                        className={`py-1.5 px-2 rounded-xl text-xs font-bold transition-all text-center cursor-pointer ${
                          idx === currentMonth
                            ? "bg-amber-600 text-white shadow-2xs"
                            : "hover:bg-slate-100 text-slate-700"
                        }`}>
                        {name.substring(0, 3)}
                      </button>
                    ))}
                  </div>
                  <div className="mt-2 pt-2 border-t border-slate-100 flex items-center justify-between px-2">
                    <button
                      type="button"
                      onClick={() => setCurrentYear((prev) => prev - 1)}
                      className="text-xs font-bold text-slate-500 hover:text-slate-900 cursor-pointer">
                      &laquo; {currentYear - 1}
                    </button>
                    <span className="text-xs font-mono font-bold text-slate-900">{currentYear}</span>
                    <button
                      type="button"
                      onClick={() => setCurrentYear((prev) => prev + 1)}
                      className="text-xs font-bold text-slate-500 hover:text-slate-900 cursor-pointer">
                      {currentYear + 1} &raquo;
                    </button>
                  </div>
                </div>
              )}
            </div>

            <div className="flex items-center gap-1.5 self-end sm:self-auto">
              <button
                type="button"
                onClick={handlePrevMonth}
                className="w-9 h-9 flex items-center justify-center rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-600 transition-colors cursor-pointer"
                title="Bulan Sebelumnya">
                <span className="material-symbols-outlined text-[18px]">chevron_left</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setCurrentMonth(now.getMonth());
                  setCurrentYear(now.getFullYear());
                }}
                className="px-3 h-9 flex items-center justify-center rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 text-xs font-bold text-slate-600 transition-colors cursor-pointer">
                Bulan Ini
              </button>
              <button
                type="button"
                onClick={handleNextMonth}
                className="w-9 h-9 flex items-center justify-center rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-600 transition-colors cursor-pointer"
                title="Bulan Berikutnya">
                <span className="material-symbols-outlined text-[18px]">chevron_right</span>
              </button>
            </div>
          </div>

          {/* Label Hari */}
          <div className="grid grid-cols-7 gap-1 text-center font-bold text-xs text-slate-400 uppercase tracking-wider py-1 border-b border-slate-100">
            <div>Min</div>
            <div>Sen</div>
            <div>Sel</div>
            <div>Rab</div>
            <div>Kam</div>
            <div>Jum</div>
            <div>Sab</div>
          </div>

          {/* Grid Mingguan: Blok Rentang Multi-Hari Menyambung + Multi-Unit Berurutan ke Bawah */}
          <div className="border border-slate-200 rounded-2xl overflow-hidden divide-y divide-slate-200">
            {calendarWeeks.map((week, wIdx) => (
              <div key={wIdx} className="bg-white">
                {/* Baris Nomor Tanggal */}
                <div className="grid grid-cols-7 divide-x divide-slate-100">
                  {week.cells.map((cell, cIdx) => {
                    const isToday = cell.iso === todayIso;
                    return (
                      <div
                        key={cIdx}
                        className={`px-2 pt-2 pb-1 min-h-[34px] flex items-center justify-between ${
                          cell.day === null ? "bg-slate-50/70" : "bg-white"
                        }`}>
                        {cell.day !== null && (
                          <span
                            className={`text-xs font-extrabold w-6 h-6 flex items-center justify-center rounded-full ${
                              isToday ? "bg-amber-600 text-white" : "text-slate-800"
                            }`}>
                            {cell.day}
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* Baris Blok Booking Multi-Hari (Setiap unit punya baris sendiri, berurutan ke bawah) */}
                <div className="px-1 pb-2.5 space-y-1 min-h-[54px]">
                  {week.bars.map((bar) => {
                    const b = bar.booking;
                    const isRtr = b.customerCategory === "RTR";
                    const isSelected = activeBooking?.id === b.id;

                    // Hanya 2 warna: Kuning (Karhun / CTN) & Hijau Tua (RTR)
                    const colorClass = isRtr
                      ? "bg-emerald-800 text-white border-emerald-950 hover:bg-emerald-900"
                      : "bg-amber-300 text-slate-900 border-amber-400 hover:bg-amber-400";

                    const roundedClass = `${bar.continuesLeft ? "rounded-l-none" : "rounded-l-lg"} ${
                      bar.continuesRight ? "rounded-r-none" : "rounded-r-lg"
                    }`;

                    return (
                      <div key={`${wIdx}-${b.id}`} className="grid grid-cols-7 gap-1">
                        <button
                          type="button"
                          onClick={() => setActiveBooking(b)}
                          style={{
                            gridColumnStart: bar.startCol + 1,
                            gridColumnEnd: `span ${bar.span}`,
                          }}
                          title={`${b.shortNopol} (${b.startDateFull} - ${b.endDateFull})`}
                          className={`px-2 py-1 border text-[11px] font-mono font-extrabold text-left truncate transition-all cursor-pointer ${colorClass} ${roundedClass} ${
                            isSelected ? "ring-2 ring-slate-900 shadow-xs" : ""
                          }`}>
                          {b.shortNopol}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>

          {/* Legenda Warna: Hanya 2 Warna (Kuning = Karhun, Hijau Tua = RTR) */}
          <div className="flex flex-wrap items-center gap-5 pt-3 border-t border-slate-100 text-xs font-bold text-slate-700">
            <div className="flex items-center gap-2">
              <span className="w-4 h-4 rounded-md bg-amber-300 border border-amber-400 inline-block" />
              <span>User Langsung (Karhun / CTN)</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-4 h-4 rounded-md bg-emerald-800 border border-emerald-950 inline-block" />
              <span>Rent to Rent (RTR)</span>
            </div>
          </div>
        </div>

        {/* Kolom Drawer Informasi Booking Aktif (4 Kolom) */}
        <div className="xl:col-span-4 space-y-5">
          {activeBooking ? (
            <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-2xs space-y-5">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div>
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">
                    Kategori Penyewa
                  </span>
                  <div className="mt-1">
                    <span
                      className={`inline-flex px-2.5 py-1 rounded-full text-xs font-extrabold border ${
                        activeBooking.customerCategory === "RTR"
                          ? "bg-emerald-800 text-white border-emerald-950"
                          : "bg-amber-300 text-slate-900 border-amber-400"
                      }`}>
                      {activeBooking.customerCategory === "RTR" ? "Rent to Rent (RTR)" : "User Langsung (Karhun)"}
                    </span>
                  </div>
                </div>
                <span className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 text-xs font-bold">
                  {activeBooking.serviceType === "LK" ? "Lepas Kunci" : activeBooking.serviceType}
                </span>
              </div>

              {/* Detail Unit Kendaraan */}
              <div className="space-y-1.5">
                <span className="text-[10px] font-bold uppercase text-slate-400 tracking-wider">Unit Armada</span>
                <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-100 flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-amber-500/10 text-amber-700 flex items-center justify-center">
                      <span className="material-symbols-outlined text-[22px]">directions_car</span>
                    </div>
                    <div>
                      <h4 className="font-mono font-extrabold text-sm text-slate-900">{activeBooking.shortNopol}</h4>
                      <p className="text-xs font-semibold text-slate-500 mt-0.5">{activeBooking.unitName}</p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Detail Penyewa */}
              <div className="space-y-1.5">
                <span className="text-[10px] font-bold uppercase text-slate-400 tracking-wider">Informasi Penyewa</span>
                <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-100 flex items-center gap-3">
                  <div className="w-9 h-9 rounded-full bg-slate-200 text-slate-700 font-extrabold text-xs flex items-center justify-center">
                    {activeBooking.renterName.substring(0, 2).toUpperCase()}
                  </div>
                  <div>
                    <h4 className="font-bold text-xs text-slate-900">{activeBooking.renterName}</h4>
                    <p className="text-xs font-mono text-slate-500 mt-0.5">{activeBooking.renterPhone || "-"}</p>
                  </div>
                </div>
              </div>

              {/* Jadwal & Total Biaya */}
              <div className="space-y-1.5">
                <span className="text-[10px] font-bold uppercase text-slate-400 tracking-wider">
                  Jadwal & Biaya Sewa
                </span>
                <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-100 space-y-2 text-xs">
                  <div className="flex justify-between items-center">
                    <span className="text-slate-500">Mulai:</span>
                    <span className="font-bold text-slate-900">{activeBooking.startDateFull}</span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-slate-500">Selesai:</span>
                    <span className="font-bold text-slate-900">{activeBooking.endDateFull}</span>
                  </div>
                  <div className="pt-2 border-t border-slate-200/60 flex justify-between items-center font-bold">
                    <span className="text-slate-700">Durasi (Inklusif):</span>
                    <span className="px-2 py-0.5 rounded-md bg-amber-100 text-amber-800">{activeBooking.duration}</span>
                  </div>
                  <div className="flex justify-between items-center font-bold">
                    <span className="text-slate-700">Total Biaya:</span>
                    <span className="text-slate-900">{formatRupiah(activeBooking.totalAmount)}</span>
                  </div>
                </div>
              </div>

              {/* Aksi Cepat + WhatsApp Gateway */}
              <div className="pt-2 space-y-2">
                <Link
                  href="/admin/departures"
                  className="w-full py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-sm transition-all cursor-pointer">
                  <span className="material-symbols-outlined text-[16px]">key</span>
                  <span>Proses Keberangkatan</span>
                </Link>

                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => handleOpenEditModal(activeBooking)}
                    className="w-full py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs transition-colors cursor-pointer">
                    Ubah Jadwal
                  </button>
                  <Link
                    href={`/admin/invoices?bookingId=${activeBooking.id}`}
                    className="w-full py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs flex items-center justify-center gap-1 transition-colors">
                    <span className="material-symbols-outlined text-[15px]">receipt_long</span>
                    <span>Invoice</span>
                  </Link>
                  <button
                    type="button"
                    onClick={() => handleOpenWaModal(activeBooking)}
                    className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer">
                    <span className="material-symbols-outlined text-[16px]">chat</span>
                    <span>WhatsApp</span>
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => setDeletingBooking(activeBooking)}
                  className="w-full py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-bold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer">
                  <span className="material-symbols-outlined text-[15px]">delete</span>
                  <span>Hapus Booking</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="bg-white rounded-2xl border border-slate-200/80 p-8 text-center text-slate-400 space-y-3">
              <span className="material-symbols-outlined text-4xl text-slate-300">event_busy</span>
              <p className="text-xs font-semibold">
                Pilih salah satu blok plat nomor di kalender untuk melihat detail jadwal.
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Tabel Ringkasan Seluruh Transaksi Booking */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-2xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-4">
          <div>
            <h2 className="text-base font-extrabold text-slate-900">Daftar Booking Bulan Ini</h2>
            <p className="text-xs text-slate-500">Klik Detail untuk melihat informasi penyewa atau kirim WhatsApp.</p>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-slate-500 uppercase text-[10px]">Filter Status:</span>
            <select
              value={tableFilterStatus}
              onChange={(e) => setTableFilterStatus(e.target.value)}
              className="h-9 px-3 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold text-slate-700 focus:outline-none focus:border-amber-600">
              <option value="Semua Status">Semua Status</option>
              <option value="Dipesan">Dipesan</option>
              <option value="Disewa">Disewa</option>
              <option value="Selesai">Selesai</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto rounded-xl border border-slate-200">
          <table className="w-full text-left border-collapse text-xs divide-y divide-slate-200">
            <thead className="bg-slate-50 text-slate-600 font-bold uppercase h-11">
              <tr className="divide-x divide-slate-200">
                <th className="px-4 py-3">Plat Nomor</th>
                <th className="px-4 py-3">Pelanggan</th>
                <th className="px-4 py-3 text-center">Kategori</th>
                <th className="px-4 py-3 text-center">Layanan</th>
                <th className="px-4 py-3">Periode</th>
                <th className="px-4 py-3 text-center">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-slate-700">
              {tableBookings.length > 0 ? (
                tableBookings.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50/80 transition-colors divide-x divide-slate-200">
                    <td className="px-4 py-3.5 font-mono font-extrabold text-slate-900">{item.shortNopol}</td>
                    <td className="px-4 py-3.5">
                      <div className="font-bold text-slate-900">{item.renterName}</div>
                      <div className="text-[11px] font-mono text-slate-400 mt-0.5">{item.renterPhone || "-"}</div>
                    </td>
                    <td className="px-4 py-3.5 text-center">
                      <span
                        className={`inline-flex px-2.5 py-1 rounded-full text-[11px] font-bold border ${
                          item.customerCategory === "RTR"
                            ? "bg-emerald-800 text-white border-emerald-950"
                            : "bg-amber-300 text-slate-900 border-amber-400"
                        }`}>
                        {item.customerCategory === "RTR" ? "RTR" : "Karhun (CTN)"}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-center font-bold">
                      {item.serviceType === "LK" ? "Lepas Kunci" : item.serviceType}
                    </td>
                    <td className="px-4 py-3.5">
                      <PeriodCell start={item.startDateFull} end={item.endDateFull} duration={item.duration} />
                    </td>
                    <td className="px-4 py-3.5 text-center">
                      <div className="flex items-center justify-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setActiveBooking(item);
                            window.scrollTo({ top: 0, behavior: "smooth" });
                          }}
                          className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs cursor-pointer">
                          Detail
                        </button>
                        <button
                          type="button"
                          onClick={() => handleOpenWaModal(item)}
                          className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs cursor-pointer">
                          WA
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeletingBooking(item)}
                          className="px-2.5 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-bold text-xs cursor-pointer">
                          Hapus
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-slate-400 font-medium">
                    Tidak ada reservasi pada bulan ini.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal WhatsApp Gateway (Template Pesan Editable + Nomor Resmi Admin) */}
      {isWaModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl border border-slate-100 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="font-extrabold text-base text-slate-900">WhatsApp Gateway Caruhun Trans</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Edit template pesan sebelum mengirim ke nomor penyewa.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsWaModalOpen(false)}
                className="w-8 h-8 rounded-full bg-slate-100 text-slate-500 hover:bg-slate-200 flex items-center justify-center cursor-pointer">
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Nomor Resmi Admin Karhun</label>
                  <input
                    type="text"
                    value={officialWaNumber}
                    onChange={(e) => {
                      setOfficialWaNumber(e.target.value);
                      if (typeof window !== "undefined") {
                        localStorage.setItem("caruhun_official_wa", e.target.value);
                      }
                    }}
                    className="w-full h-9 px-3 rounded-xl bg-slate-50 border border-slate-200 font-mono font-bold text-slate-800 focus:outline-none focus:border-amber-600"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Nomor Tujuan Penyewa</label>
                  <input
                    type="text"
                    value={waTargetPhone}
                    onChange={(e) => setWaTargetPhone(e.target.value)}
                    placeholder="08xxxxxxxxxx"
                    className="w-full h-9 px-3 rounded-xl bg-slate-50 border border-slate-200 font-mono font-bold text-slate-800 focus:outline-none focus:border-amber-600"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Template Pesan (Dapat Diedit Manual)</label>
                <textarea
                  rows={9}
                  value={waMessage}
                  onChange={(e) => setWaMessage(e.target.value)}
                  className="w-full p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs font-medium text-slate-800 focus:bg-white focus:outline-none focus:border-amber-600"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(waMessage);
                  setWaCopied(true);
                  setTimeout(() => setWaCopied(false), 2000);
                }}
                className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer">
                {waCopied ? "Tersalin!" : "Salin Teks"}
              </button>
              <a
                href={`https://wa.me/${normalizeWaPhone(waTargetPhone)}?text=${encodeURIComponent(waMessage)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold flex items-center gap-1.5 shadow-sm">
                <span className="material-symbols-outlined text-[16px]">send</span>
                <span>Kirim via WhatsApp</span>
              </a>
            </div>
          </div>
        </div>
      )}

      {/* Modal Ubah Jadwal Booking */}
      {isEditModalOpen && editingBooking && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 sm:p-7 shadow-2xl border border-slate-100 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="font-extrabold text-base text-slate-900">Ubah Jadwal Booking Sewa</h3>
                <p className="text-xs text-slate-500 mt-0.5 font-medium">
                  {editingBooking.shortNopol} • {editingBooking.unitName}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsEditModalOpen(false)}
                className="w-8 h-8 rounded-full bg-slate-100 text-slate-500 hover:bg-slate-200 flex items-center justify-center cursor-pointer">
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            </div>

            <form onSubmit={handleSaveSchedule} className="space-y-4">
              {scheduleMsg && (
                <div
                  className={`p-3 rounded-xl border text-xs font-semibold flex items-center gap-2 ${
                    scheduleMsg.type === "success"
                      ? "bg-emerald-50 border-emerald-200 text-emerald-700"
                      : "bg-rose-50 border-rose-200 text-rose-700"
                  }`}>
                  <span>{scheduleMsg.text}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">Nama Penyewa</label>
                  <input
                    type="text"
                    required
                    value={editRenterName}
                    onChange={(e) => setEditRenterName(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl bg-white border border-slate-200 text-xs font-bold text-slate-800"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">Kontak (HP / WA)</label>
                  <input
                    type="tel"
                    required
                    value={editRenterPhone}
                    onChange={(e) => setEditRenterPhone(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl bg-white border border-slate-200 text-xs font-mono font-bold text-slate-800"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Tanggal Mulai</label>
                  <input
                    type="date"
                    required
                    value={editStartDate}
                    onChange={(e) => setEditStartDate(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Tanggal Selesai</label>
                  <input
                    type="date"
                    required
                    value={editEndDate}
                    onChange={(e) => setEditEndDate(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Kategori Warna</label>
                  <select
                    value={editCategory}
                    onChange={(e) => setEditCategory(e.target.value as "CTN" | "RTR")}
                    className="w-full h-10 px-3 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold">
                    <option value="CTN">User Langsung (Kuning)</option>
                    <option value="RTR">Rent to Rent / RTR (Hijau Tua)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Status</label>
                  <select
                    value={editStatus}
                    onChange={(e) => setEditStatus(e.target.value as UnitStatus)}
                    className="w-full h-10 px-3 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold">
                    <option value="Dipesan">Dipesan</option>
                    <option value="Disewa">Disewa</option>
                    <option value="Selesai">Selesai</option>
                  </select>
                </div>
              </div>

              <div className="flex justify-end gap-2.5 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsEditModalOpen(false)}
                  className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer">
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isSavingSchedule}
                  className="px-5 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-extrabold shadow-sm cursor-pointer disabled:opacity-50">
                  {isSavingSchedule ? "Menyimpan..." : "Simpan Perubahan"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* Modal Konfirmasi Hapus Booking */}
      {deletingBooking && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
          <div className="bg-white rounded-3xl max-w-sm w-full p-6 shadow-2xl border border-slate-100 space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-100 text-rose-600 flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined">delete_forever</span>
              </div>
              <div>
                <h3 className="font-extrabold text-sm text-slate-900">Hapus Data Booking?</h3>
                <p className="text-xs text-slate-500">
                  {deletingBooking.shortNopol} &bull; {deletingBooking.renterName}
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDeletingBooking(null)}
                className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer">
                Batal
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={handleDeleteBooking}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold cursor-pointer disabled:opacity-50">
                {isDeleting ? "Menghapus..." : "Ya, Hapus"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function BookingsPageSkeleton() {
  return (
    <div className="w-full min-h-screen p-6 lg:p-8 space-y-6 animate-pulse bg-slate-50/50">
      <div className="h-24 bg-white rounded-2xl border border-slate-200" />
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <div className="xl:col-span-8 h-[480px] bg-white rounded-2xl border border-slate-200" />
        <div className="xl:col-span-4 h-[480px] bg-white rounded-2xl border border-slate-200" />
      </div>
    </div>
  );
}

function PeriodCell({ start, end, duration }: { start: string; end: string; duration?: string }) {
  const [startDate, startTime = ""] = start.split(" • ");
  const [endDate, endTime = ""] = end.split(" • ");

  return (
    <div className="space-y-1">
      <div className="flex items-center gap-2">
        <span className="w-11 text-[10px] font-bold text-slate-400 uppercase">Mulai</span>
        <span className="font-bold text-slate-900">{startDate}</span>
        <span className="font-mono text-[11px] text-slate-500">{startTime.replace(" WIB", "")}</span>
      </div>
      <div className="flex items-center gap-2">
        <span className="w-11 text-[10px] font-bold text-slate-400 uppercase">Selesai</span>
        <span className="font-bold text-slate-900">{endDate}</span>
        <span className="font-mono text-[11px] text-slate-500">{endTime.replace(" WIB", "")}</span>
        {duration && (
          <span className="ml-1 px-1.5 py-0.5 rounded bg-sky-50 border border-sky-200 text-sky-700 text-[10px] font-bold">
            {duration}
          </span>
        )}
      </div>
    </div>
  );
}
