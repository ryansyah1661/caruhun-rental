"use client";

import React, { useState, useMemo } from "react";
import Link from "next/link";
import { useTracking, GpsVehicleItem, IopGpsDeviceItem } from "@/lib/use-tracking";
import { api } from "@/lib/api";
import { useQueryClient } from "@tanstack/react-query";
import LiveFleetMap from "@/components/admin/LiveFleetMap";

export default function FleetGpsTrackingPage() {
  const qc = useQueryClient();
  const [autoRefresh, setAutoRefresh] = useState(false);
  const { data, isLoading, isError, refetch, isFetching } = useTracking(autoRefresh);

  const [searchQuery, setSearchQuery] = useState("");
  const [filterGpsStatus, setFilterGpsStatus] = useState<string>("all");
  const [selectedVehicleId, setSelectedVehicleId] = useState<string | null>(null);
  const [editingVehicle, setEditingVehicle] = useState<GpsVehicleItem | null>(null);

  // Form states for editing vehicle and GPS
  const [editBrand, setEditBrand] = useState("");
  const [editModel, setEditModel] = useState("");
  const [editNopol, setEditNopol] = useState("");
  const [editGpsId, setEditGpsId] = useState("");
  const [editGpsProvider, setEditGpsProvider] = useState("IOP GPS");
  const [editSimNumber, setEditSimNumber] = useState("");
  const [editGpsStatus, setEditGpsStatus] = useState<"moving" | "parked" | "offline" | "uninstalled">("parked");
  const [editEngineStatus, setEditEngineStatus] = useState<"on" | "off">("off");
  const [editSpeed, setEditSpeed] = useState<number>(0);
  const [editLocationName, setEditLocationName] = useState("");
  const [editLat, setEditLat] = useState<number>(-6.595024);
  const [editLng, setEditLng] = useState<number>(106.805541);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isPinging, setIsPinging] = useState(false);
  const [isSyncingIop, setIsSyncingIop] = useState(false);
  const [iopDevices, setIopDevices] = useState<IopGpsDeviceItem[]>([]);
  const [isLoadingIopDevices, setIsLoadingIopDevices] = useState(false);
  const [showIopPicker, setShowIopPicker] = useState(false);
  const [toast, setToast] = useState<{ type: "success" | "error"; message: string } | null>(null);

  const vehicles = useMemo(() => (data?.vehicles || []) as GpsVehicleItem[], [data?.vehicles]);
  const stats = data?.stats || {
    total: vehicles.length,
    with_gps: vehicles.filter((v) => v.has_gps).length,
    moving: vehicles.filter((v) => v.gps_status === "moving").length,
    parked: vehicles.filter((v) => v.gps_status === "parked").length,
    offline: vehicles.filter((v) => v.gps_status === "offline" || v.gps_status === "uninstalled").length,
  };

  const showToast = (type: "success" | "error", message: string) => {
    setToast({ type, message });
    setTimeout(() => setToast(null), 4000);
  };

  const filteredVehicles = useMemo(() => {
    return vehicles.filter((v) => {
      const matchFilter =
        filterGpsStatus === "all" ||
        (filterGpsStatus === "moving" && v.gps_status === "moving") ||
        (filterGpsStatus === "parked" && v.gps_status === "parked") ||
        (filterGpsStatus === "offline" && (v.gps_status === "offline" || v.gps_status === "uninstalled"));

      const q = searchQuery.toLowerCase();
      const matchSearch =
        v.nopol.toLowerCase().includes(q) ||
        v.name.toLowerCase().includes(q) ||
        (v.gps_device_id || "").toLowerCase().includes(q) ||
        (v.last_location_name || "").toLowerCase().includes(q);

      return matchFilter && matchSearch;
    });
  }, [vehicles, filterGpsStatus, searchQuery]);

  const activeFocusVehicle = useMemo(
    () => vehicles.find((v) => v.id === selectedVehicleId) || filteredVehicles[0] || null,
    [vehicles, selectedVehicleId, filteredVehicles]
  );

  const handleOpenEdit = (v: GpsVehicleItem) => {
    setEditingVehicle(v);
    setShowIopPicker(false);
    setEditBrand(v.brand || v.name.split(" ")[0] || "");
    setEditModel(v.model || v.name.split(" ").slice(1).join(" ") || "");
    setEditNopol(v.nopol);
    setEditGpsId(v.gps_device_id || "");
    setEditGpsProvider(v.gps_provider || "IOP GPS");
    setEditSimNumber(v.gps_sim_number || "");
    setEditGpsStatus(v.gps_status || "parked");
    setEditEngineStatus(v.engine_status || "off");
    setEditSpeed(v.last_speed || 0);
    setEditLocationName(v.last_location_name || "");
    setEditLat(v.last_latitude || -6.595024);
    setEditLng(v.last_longitude || 106.805541);
  };

  const handleSaveEdit = async () => {
    if (!editingVehicle) return;
    setIsSubmitting(true);
    try {
      await api.put(`/admin/tracking/${editingVehicle.id}`, {
        brand: editBrand.trim(),
        model: editModel.trim(),
        plate_number: editNopol.trim(),
        gps_device_id: editGpsId.trim() || null,
        gps_provider: editGpsProvider.trim(),
        gps_sim_number: editSimNumber.trim() || null,
        gps_status: editGpsStatus,
        engine_status: editEngineStatus,
        last_speed: editGpsStatus === "moving" ? Math.max(1, editSpeed) : 0,
        last_location_name: editLocationName.trim(),
        last_latitude: editLat,
        last_longitude: editLng,
      });

      qc.invalidateQueries({ queryKey: ["admin", "tracking"] });
      qc.invalidateQueries({ queryKey: ["admin", "vehicles"] });
      showToast("success", `Data unit & GPS ${editNopol} berhasil diperbarui.`);
      setEditingVehicle(null);
    } catch {
      showToast("error", "Gagal menyimpan perubahan data GPS.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSimulatePing = async () => {
    setIsPinging(true);
    try {
      const res = await api.post("/admin/tracking/simulate-ping");
      qc.invalidateQueries({ queryKey: ["admin", "tracking"] });
      showToast("success", res.data?.message || "Koordinat armada bergerak berhasil diperbarui secara live!");
    } catch {
      showToast("error", "Gagal memperbarui sinyal ping GPS.");
    } finally {
      setIsPinging(false);
    }
  };

  const handleSyncIopGps = async () => {
    setIsSyncingIop(true);
    try {
      const res = await api.post("/admin/tracking/sync-iopgps");
      qc.invalidateQueries({ queryKey: ["admin", "tracking"] });
      showToast("success", res.data?.message || "Sinkronisasi IOP GPS selesai.");
    } catch (err: any) {
      const msg = err?.response?.data?.message || "Gagal terhubung ke IOP GPS Open API.";
      showToast("error", msg);
    } finally {
      setIsSyncingIop(false);
    }
  };

  const handleFetchIopDevices = async () => {
    if (showIopPicker && iopDevices.length > 0) {
      setShowIopPicker(false);
      return;
    }
    setShowIopPicker(true);
    setIsLoadingIopDevices(true);
    try {
      const res = await api.get<{ devices: IopGpsDeviceItem[] }>("/admin/tracking/iopgps/devices");
      setIopDevices(res.data?.devices || []);
    } catch (err: any) {
      showToast("error", err?.response?.data?.message || "Gagal mengambil daftar perangkat IOP GPS.");
    } finally {
      setIsLoadingIopDevices(false);
    }
  };

  // Quick preset coordinates
  const setPresetLocation = (name: string, lat: number, lng: number) => {
    setEditLocationName(name);
    setEditLat(lat);
    setEditLng(lng);
  };

  if (isLoading) {
    return <TrackingSkeleton />;
  }

  if (isError) {
    return (
      <div className="p-6 lg:p-8 min-h-screen bg-slate-50/50 flex items-center justify-center">
        <div className="bg-white border border-rose-200 rounded-3xl p-8 max-w-md w-full text-center space-y-4 shadow-sm">
          <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center mx-auto">
            <span className="material-symbols-outlined text-2xl">error</span>
          </div>
          <div>
            <h2 className="text-base font-extrabold text-slate-900">Gagal Memuat Data Monitoring GPS</h2>
            <p className="text-xs text-slate-500 mt-1">
              Terjadi kendala saat mengambil data posisi armada dari server. Silakan coba muat ulang.
            </p>
          </div>
          <button
            type="button"
            onClick={() => refetch()}
            className="px-5 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold cursor-pointer">
            Muat Ulang Data
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full font-body-md text-slate-800 antialiased bg-slate-50/50 min-h-screen p-6 lg:p-8 space-y-6">
      {/* Toast Notifikasi */}
      {toast && (
        <div
          className={`fixed top-6 right-6 z-50 px-5 py-3.5 rounded-xl shadow-xl flex items-center gap-3 border text-sm font-bold transition-all ${
            toast.type === "success"
              ? "bg-emerald-600 text-white border-emerald-700"
              : "bg-rose-600 text-white border-rose-700"
          }`}>
          <span className="material-symbols-outlined text-xl">
            {toast.type === "success" ? "check_circle" : "error"}
          </span>
          <span>{toast.message}</span>
        </div>
      )}

      {/* Header Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-white p-6 rounded-2xl border border-slate-200/80 shadow-2xs">
        <div>
          <div className="flex items-center gap-2 text-xs text-slate-400 mb-1 font-medium">
            <Link href="/admin" className="hover:text-amber-600">Dashboard</Link>
            <span>&rsaquo;</span>
            <Link href="/admin/vehicles" className="hover:text-amber-600">Armada</Link>
            <span>&rsaquo;</span>
            <span className="text-slate-800 font-bold">Monitoring GPS</span>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-2xl lg:text-3xl font-extrabold text-slate-900 tracking-tight">
              Monitoring GPS & Posisi Armada
            </h1>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              {data?.iopgps_appid ? `IOP GPS (${data.iopgps_appid})` : "IOP GPS Aktif"}
            </span>
          </div>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            Pantau posisi live, kecepatan, dan kontak mesin unit armada Caruhun secara real-time.
          </p>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center gap-2.5">
          {/* Tombol Segarkan Manual */}
          <button
            type="button"
            onClick={() => {
              refetch();
              showToast("success", "Data armada GPS berhasil diperbarui.");
            }}
            disabled={isFetching}
            className="px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 font-bold text-xs flex items-center gap-2 shadow-2xs transition-all cursor-pointer disabled:opacity-50">
            <span className={`material-symbols-outlined text-[18px] text-slate-500 ${isFetching ? "animate-spin" : ""}`}>
              refresh
            </span>
            <span>{isFetching ? "Menyegarkan..." : "Segarkan"}</span>
          </button>

          {/* Toggle Mode Live Real-Time (ala GoCar) */}
          <button
            type="button"
            onClick={() => setAutoRefresh((prev) => !prev)}
            className={`px-3 py-2.5 rounded-xl border text-xs font-bold flex items-center gap-2 transition-all cursor-pointer ${
              autoRefresh
                ? "bg-emerald-50 border-emerald-300 text-emerald-800"
                : "bg-white border-slate-200 text-slate-600 hover:bg-slate-50"
            }`}>
            <span className={`w-2 h-2 rounded-full ${autoRefresh ? "bg-emerald-500 animate-pulse" : "bg-slate-300"}`} />
            <span>Mode Live: {autoRefresh ? "Aktif (5d)" : "Mati"}</span>
          </button>

          <button
            type="button"
            onClick={handleSyncIopGps}
            disabled={isSyncingIop}
            className="px-4 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs flex items-center gap-2 shadow-sm transition-all cursor-pointer disabled:opacity-50">
            <span className={`material-symbols-outlined text-[18px] ${isSyncingIop ? "animate-spin" : ""}`}>
              satellite_alt
            </span>
            <span>{isSyncingIop ? "Menyinkronkan..." : "Sinkron IOP GPS"}</span>
          </button>

          <button
            type="button"
            onClick={handleSimulatePing}
            disabled={isPinging}
            className="px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs flex items-center gap-2 shadow-sm transition-all cursor-pointer disabled:opacity-50">
            <span className={`material-symbols-outlined text-[18px] text-emerald-400 ${isPinging ? "animate-spin" : ""}`}>
              sync
            </span>
            <span>{isPinging ? "Memperbarui GPS..." : "Simulasi Live Ping"}</span>
          </button>

          <Link
            href="/admin/vehicles"
            className="px-4 py-2.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 font-bold text-xs flex items-center gap-2 shadow-2xs transition-all cursor-pointer">
            <span className="material-symbols-outlined text-[18px]">directions_car</span>
            <span>Kelola Mobil</span>
          </Link>
        </div>
      </div>

      {/* Info Banner Integrasi IOP GPS */}
      <div className="bg-amber-50/70 border border-amber-200/90 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-slate-700">
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-xl bg-amber-500/10 text-amber-700 flex items-center justify-center shrink-0 mt-0.5">
            <span className="material-symbols-outlined text-xl">satellite_alt</span>
          </div>
          <div>
            <span className="font-extrabold text-slate-900 text-sm block">
              Integrasi Platform GPS: IOP GPS (Jimi IoT / Concox)
            </span>
            <p className="text-slate-600 mt-0.5 leading-relaxed">
              Modul telah siap menghubungkan API IOP GPS. Anda dapat mendaftarkan Device ID / IMEI GPS pada masing-masing unit di bawah ini. Ketika API Key resmi dari IOP GPS dimasukkan, seluruh koordinat dan status mesin akan sinkron otomatis 24 jam.
            </p>
          </div>
        </div>
        <div className="self-end sm:self-center shrink-0">
          <span className="px-3 py-1 rounded-lg bg-amber-200/70 text-amber-900 font-extrabold text-[11px] uppercase tracking-wider">
            API Ready
          </span>
        </div>
      </div>

      {/* KPI Cards GPS */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        {/* Total Unit */}
        <div
          onClick={() => setFilterGpsStatus("all")}
          className={`p-4 rounded-2xl border shadow-2xs flex flex-col justify-between cursor-pointer transition-all ${
            filterGpsStatus === "all" ? "bg-slate-900 text-white border-slate-900" : "bg-white border-slate-200/80 hover:border-slate-300"
          }`}>
          <span className={`text-[11px] font-bold uppercase tracking-wider ${filterGpsStatus === "all" ? "text-slate-400" : "text-slate-500"}`}>
            Total Armada
          </span>
          <div className="mt-3 flex items-baseline justify-between">
            <span className="text-2xl font-black">{stats.total}</span>
            <span className="text-xs font-semibold opacity-70">Unit</span>
          </div>
        </div>

        {/* GPS Terpasang */}
        <div className="p-4 rounded-2xl border border-slate-200/80 bg-white shadow-2xs flex flex-col justify-between">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Terpasang GPS IOP
          </span>
          <div className="mt-3 flex items-baseline justify-between">
            <span className="text-2xl font-black text-amber-600">{stats.with_gps}</span>
            <span className="text-xs font-bold text-amber-700 bg-amber-50 px-2 py-0.5 rounded-md">
              {Math.round((stats.with_gps / (stats.total || 1)) * 100)}%
            </span>
          </div>
        </div>

        {/* Sedang Bergerak */}
        <div
          onClick={() => setFilterGpsStatus("moving")}
          className={`p-4 rounded-2xl border shadow-2xs flex flex-col justify-between cursor-pointer transition-all ${
            filterGpsStatus === "moving" ? "bg-emerald-600 text-white border-emerald-600" : "bg-white border-slate-200/80 hover:border-slate-300"
          }`}>
          <div className="flex items-center justify-between">
            <span className={`text-[11px] font-bold uppercase tracking-wider ${filterGpsStatus === "moving" ? "text-emerald-100" : "text-emerald-700"}`}>
              Sedang Bergerak
            </span>
            <span className={`w-2 h-2 rounded-full ${filterGpsStatus === "moving" ? "bg-white animate-ping" : "bg-emerald-500 animate-pulse"}`} />
          </div>
          <div className="mt-3 flex items-baseline justify-between">
            <span className="text-2xl font-black">{stats.moving}</span>
            <span className="text-xs font-semibold opacity-80">Jalan</span>
          </div>
        </div>

        {/* Parkir */}
        <div
          onClick={() => setFilterGpsStatus("parked")}
          className={`p-4 rounded-2xl border shadow-2xs flex flex-col justify-between cursor-pointer transition-all ${
            filterGpsStatus === "parked" ? "bg-amber-600 text-white border-amber-600" : "bg-white border-slate-200/80 hover:border-slate-300"
          }`}>
          <span className={`text-[11px] font-bold uppercase tracking-wider ${filterGpsStatus === "parked" ? "text-amber-100" : "text-amber-700"}`}>
            Parkir / Diam
          </span>
          <div className="mt-3 flex items-baseline justify-between">
            <span className="text-2xl font-black">{stats.parked}</span>
            <span className="text-xs font-semibold opacity-80">Pool / Lokasi</span>
          </div>
        </div>

        {/* Offline */}
        <div
          onClick={() => setFilterGpsStatus("offline")}
          className={`p-4 rounded-2xl border shadow-2xs flex flex-col justify-between cursor-pointer transition-all ${
            filterGpsStatus === "offline" ? "bg-slate-700 text-white border-slate-700" : "bg-white border-slate-200/80 hover:border-slate-300"
          }`}>
          <span className={`text-[11px] font-bold uppercase tracking-wider ${filterGpsStatus === "offline" ? "text-slate-300" : "text-slate-500"}`}>
            Offline / No GPS
          </span>
          <div className="mt-3 flex items-baseline justify-between">
            <span className="text-2xl font-black">{stats.offline}</span>
            <span className="text-xs font-semibold opacity-80">Unit</span>
          </div>
        </div>
      </div>

      {/* Main Grid: Visual Map & Vehicle List */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column (7 Kolom): Interactive Map View */}
        <div className="lg:col-span-7 bg-white rounded-3xl border border-slate-200/90 shadow-2xs overflow-hidden flex flex-col">
          {/* Map Header */}
          <div className="p-4 sm:p-5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50/50">
            <div>
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-amber-600 text-xl">map</span>
                <h2 className="text-sm sm:text-base font-extrabold text-slate-900">
                  Peta Posisi Armada (Seluruh Indonesia)
                </h2>
              </div>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Klik pin armada pada peta untuk melihat rincian koordinat, kecepatan, dan info unit.
              </p>
            </div>

            {/* Selected unit indicator */}
            {activeFocusVehicle && (
              <div className="px-3 py-1.5 rounded-xl bg-white border border-slate-200 text-xs font-bold text-slate-800 flex items-center gap-2 shadow-2xs shrink-0">
                <span className={`w-2 h-2 rounded-full ${activeFocusVehicle.gps_status === "moving" ? "bg-emerald-500 animate-pulse" : "bg-amber-500"}`} />
                <span>{activeFocusVehicle.nopol}</span>
                <span className="text-slate-400 font-normal">• {activeFocusVehicle.name}</span>
              </div>
            )}
          </div>

          {/* Interactive Live Fleet Map (Ikon Mobil Top-Down & Animasi Meluncur ala GoCar) */}
          <LiveFleetMap
            vehicles={filteredVehicles}
            selectedVehicleId={activeFocusVehicle?.id || null}
            onSelectVehicle={(v) => setSelectedVehicleId(v.id)}
          />

          {/* Focus Vehicle Details Panel (Di bawah peta agar peta 100% terlihat utuh) */}
          {activeFocusVehicle && (
            <div className="p-4 sm:p-5 border-t border-slate-100 bg-white space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                    activeFocusVehicle.gps_status === "moving"
                      ? "bg-emerald-500 text-white"
                      : activeFocusVehicle.gps_status === "parked"
                      ? "bg-amber-500 text-white"
                      : "bg-slate-400 text-white"
                  }`}>
                    <span className="material-symbols-outlined text-2xl">directions_car</span>
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-extrabold text-sm text-slate-900">{activeFocusVehicle.nopol}</span>
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${
                        activeFocusVehicle.gps_status === "moving"
                          ? "bg-emerald-100 text-emerald-800"
                          : activeFocusVehicle.gps_status === "parked"
                          ? "bg-amber-100 text-amber-800"
                          : "bg-slate-100 text-slate-600"
                      }`}>
                        {activeFocusVehicle.gps_status === "moving" ? "Bergerak" : activeFocusVehicle.gps_status === "parked" ? "Parkir" : "Offline"}
                      </span>
                    </div>
                    <span className="text-xs font-semibold text-slate-600 block">{activeFocusVehicle.name}</span>
                  </div>
                </div>

                {/* Speed Badge */}
                <div className="text-right shrink-0">
                  <span className="text-lg font-black text-slate-900 block font-mono">
                    {activeFocusVehicle.last_speed} <span className="text-[10px] font-bold text-slate-500">km/h</span>
                  </span>
                  <span className={`text-[10px] font-bold ${activeFocusVehicle.engine_status === "on" ? "text-emerald-600" : "text-slate-400"}`}>
                    {activeFocusVehicle.engine_status === "on" ? "⚡ ACC ON (Mesin Hidup)" : "⚪ ACC OFF (Mesin Mati)"}
                  </span>
                </div>
              </div>

              {/* Location text */}
              <div className="bg-slate-50 rounded-xl p-2.5 border border-slate-100 text-[11px] text-slate-700 flex items-start gap-2">
                <span className="material-symbols-outlined text-amber-600 text-base shrink-0 mt-0.5">location_on</span>
                <div className="overflow-hidden">
                  <span className="font-bold block truncate">{activeFocusVehicle.last_location_name}</span>
                  <span className="text-slate-400 font-mono text-[10px]">
                    Lat: {activeFocusVehicle.last_latitude?.toFixed(5)}, Lng: {activeFocusVehicle.last_longitude?.toFixed(5)} • {activeFocusVehicle.last_gps_updated_at}
                  </span>
                </div>
              </div>

              {/* Actions */}
              <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-100">
                <span className="text-[10px] text-slate-400 font-mono">
                  IMEI: {activeFocusVehicle.gps_device_id || "Belum Terpasang"}
                </span>
                <div className="flex items-center gap-1.5">
                  <a
                    href={`https://www.google.com/maps?q=${activeFocusVehicle.last_latitude},${activeFocusVehicle.last_longitude}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold inline-flex items-center gap-1 transition-colors">
                    <span>Google Maps</span>
                    <span className="material-symbols-outlined text-xs">open_in_new</span>
                  </a>
                  <button
                    type="button"
                    onClick={() => handleOpenEdit(activeFocusVehicle)}
                    className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold inline-flex items-center gap-1 shadow-2xs transition-colors cursor-pointer">
                    <span className="material-symbols-outlined text-xs">edit</span>
                    <span>Edit Unit & GPS</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Right Column (5 Kolom): Fleet List & Quick Status */}
        <div className="lg:col-span-5 bg-white rounded-3xl border border-slate-200/90 shadow-2xs p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <h3 className="text-sm font-extrabold text-slate-900">Daftar Armada Terpantau</h3>
              <p className="text-[11px] text-slate-400">Total {filteredVehicles.length} unit terpantau di sistem</p>
            </div>
            <span className="px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-600 text-[10px] font-bold">
              GPS Provider: IOP
            </span>
          </div>

          {/* Search Bar */}
          <div className="relative">
            <span className="material-symbols-outlined text-slate-400 text-lg absolute left-3 top-1/2 -translate-y-1/2">
              search
            </span>
            <input
              type="text"
              placeholder="Cari nopol, nama mobil, atau IMEI..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs focus:outline-none focus:border-amber-500"
            />
          </div>

          {/* Filter Pills */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-xs">
            {[
              { id: "all", label: "Semua" },
              { id: "moving", label: "Bergerak" },
              { id: "parked", label: "Parkir" },
              { id: "offline", label: "Offline" },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilterGpsStatus(tab.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                  filterGpsStatus === tab.id
                    ? "bg-slate-900 text-white shadow-2xs"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}>
                {tab.label}
              </button>
            ))}
          </div>

          {/* Vehicle Items List */}
          <div className="space-y-2.5 max-h-[460px] overflow-y-auto pr-1">
            {filteredVehicles.length > 0 ? (
              filteredVehicles.map((v) => {
                const isSelected = activeFocusVehicle?.id === v.id;
                return (
                  <div
                    key={v.id}
                    onClick={() => setSelectedVehicleId(v.id)}
                    className={`p-3.5 rounded-2xl border transition-all cursor-pointer ${
                      isSelected
                        ? "bg-amber-50/60 border-amber-400 ring-2 ring-amber-300/40 shadow-xs"
                        : "bg-white border-slate-200/80 hover:border-slate-300 hover:bg-slate-50/50"
                    }`}>
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                          v.gps_status === "moving"
                            ? "bg-emerald-50 text-emerald-600 font-bold"
                            : v.gps_status === "parked"
                            ? "bg-amber-50 text-amber-600"
                            : "bg-slate-100 text-slate-400"
                        }`}>
                          <span className="material-symbols-outlined text-lg">directions_car</span>
                        </div>
                        <div>
                          <div className="flex items-center gap-1.5">
                            <span className="font-extrabold text-xs text-slate-900">{v.nopol}</span>
                            <span className={`w-1.5 h-1.5 rounded-full ${
                              v.gps_status === "moving" ? "bg-emerald-500 animate-pulse" : v.gps_status === "parked" ? "bg-amber-500" : "bg-slate-300"
                            }`} />
                          </div>
                          <span className="text-[11px] text-slate-600 font-semibold truncate block max-w-[170px]">
                            {v.name}
                          </span>
                        </div>
                      </div>

                      <div className="text-right">
                        <span className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase ${
                          v.gps_status === "moving"
                            ? "bg-emerald-100 text-emerald-800"
                            : v.gps_status === "parked"
                            ? "bg-amber-100 text-amber-800"
                            : "bg-slate-100 text-slate-600"
                        }`}>
                          {v.gps_status === "moving" ? `${v.last_speed} km/h` : v.gps_status === "parked" ? "Parkir" : "Offline"}
                        </span>
                        <span className="block text-[10px] text-slate-400 mt-0.5">{v.last_gps_updated_at}</span>
                      </div>
                    </div>

                    <div className="mt-2 pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
                      <span className="truncate max-w-[200px] text-slate-600">
                        {v.last_location_name}
                      </span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleOpenEdit(v);
                        }}
                        className="text-amber-700 hover:text-amber-800 font-bold hover:underline shrink-0 p-1 cursor-pointer">
                        Edit
                      </button>
                    </div>
                  </div>
                );
              })
            ) : (
              <div className="text-center py-12 text-slate-400 text-xs">
                Tidak ada kendaraan yang cocok dengan filter.
              </div>
            )}
          </div>
        </div>
      </div>

      {/* ================= MODAL EDIT DATA MOBIL & GPS (IOP) ================= */}
      {editingVehicle && (
        <div
          onClick={() => setEditingVehicle(null)}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-fadeIn cursor-pointer overflow-y-auto">
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 space-y-5 cursor-default my-8">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className="material-symbols-outlined text-amber-600 text-xl">satellite_alt</span>
                  <h3 className="font-extrabold text-base text-slate-900">
                    Edit Data Unit & GPS Monitoring
                  </h3>
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
                  Ubah data nama, plat nomor, dan konfigurasi alat GPS IOP pada kendaraan ini.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingVehicle(null)}
                className="w-8 h-8 rounded-xl bg-slate-100 text-slate-500 flex items-center justify-center hover:bg-slate-200 cursor-pointer">
                <span className="material-symbols-outlined text-sm">close</span>
              </button>
            </div>

            <div className="space-y-4 text-xs">
              {/* Bagian 1: Identitas Kendaraan */}
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-3">
                <span className="font-extrabold text-slate-900 block text-xs">
                  1. Identitas Kendaraan
                </span>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Plat Nomor (Nopol)</label>
                    <input
                      type="text"
                      required
                      value={editNopol}
                      onChange={(e) => setEditNopol(e.target.value.toUpperCase())}
                      placeholder="Contoh: F 1234 AB"
                      className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs font-mono font-bold focus:outline-none focus:border-amber-500 uppercase"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Merk (Brand)</label>
                    <input
                      type="text"
                      required
                      value={editBrand}
                      onChange={(e) => setEditBrand(e.target.value)}
                      placeholder="Contoh: Toyota"
                      className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs font-semibold focus:outline-none focus:border-amber-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Tipe / Model Mobil</label>
                  <input
                    type="text"
                    required
                    value={editModel}
                    onChange={(e) => setEditModel(e.target.value)}
                    placeholder="Contoh: Innova Zenix 2.0 V CVT"
                    className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs font-semibold focus:outline-none focus:border-amber-500"
                  />
                </div>
              </div>

              {/* Bagian 2: Pengaturan GPS (IOP Platform) */}
              <div className="p-4 rounded-2xl bg-amber-50/50 border border-amber-200/80 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-extrabold text-slate-900 block text-xs">
                    2. Data Perangkat GPS (IOP Platform)
                  </span>
                  <button
                    type="button"
                    onClick={handleFetchIopDevices}
                    className="px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-[10px] font-bold flex items-center gap-1 cursor-pointer transition-colors">
                    <span className="material-symbols-outlined text-[13px]">cloud_download</span>
                    <span>{showIopPicker ? "Tutup Daftar IOP" : "Ambil dari IOP GPS"}</span>
                  </button>
                </div>

                {showIopPicker && (
                  <div className="p-2.5 rounded-xl bg-white border border-amber-200 space-y-1.5">
                    <p className="text-[10px] font-bold text-slate-500">
                      Perangkat terdaftar di akun IOP GPS ({data?.iopgps_appid || "testdemo"}):
                    </p>
                    {isLoadingIopDevices ? (
                      <p className="text-[11px] text-slate-400 py-2">Mengambil daftar perangkat dari open.iopgps.com...</p>
                    ) : iopDevices.length === 0 ? (
                      <p className="text-[11px] text-slate-400 py-2">Tidak ada perangkat ditemukan.</p>
                    ) : (
                      <div className="max-h-36 overflow-y-auto space-y-1">
                        {iopDevices.map((dev) => (
                          <button
                            key={dev.imei}
                            type="button"
                            onClick={() => {
                              setEditGpsId(dev.imei);
                              if (dev.sim_number) setEditSimNumber(dev.sim_number);
                              setShowIopPicker(false);
                              showToast("success", `IMEI ${dev.imei} (${dev.device_name}) dipilih.`);
                            }}
                            className="w-full text-left px-2.5 py-1.5 rounded-lg border border-slate-200 hover:border-amber-400 hover:bg-amber-50/50 transition-all flex items-center justify-between gap-2 cursor-pointer">
                            <div>
                              <p className="text-[11px] font-bold text-slate-900">
                                {dev.device_name} <span className="font-mono text-amber-700">({dev.imei})</span>
                              </p>
                              <p className="text-[10px] text-slate-500">
                                Tipe: {dev.device_type} • Status IOP: {dev.iop_status}
                                {dev.linked_vehicle ? ` • Dipakai: ${dev.linked_vehicle.nopol}` : ""}
                              </p>
                            </div>
                            <span className="text-[10px] font-bold text-amber-600 shrink-0">Pilih</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Device ID / IMEI GPS</label>
                    <input
                      type="text"
                      value={editGpsId}
                      onChange={(e) => setEditGpsId(e.target.value)}
                      placeholder="Contoh: 8672010000031415"
                      className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs font-mono font-bold focus:outline-none focus:border-amber-500"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Nama Provider GPS</label>
                    <input
                      type="text"
                      value={editGpsProvider}
                      onChange={(e) => setEditGpsProvider(e.target.value)}
                      placeholder="IOP GPS"
                      className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs font-bold text-slate-800 focus:outline-none focus:border-amber-500"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Status GPS</label>
                    <select
                      value={editGpsStatus}
                      onChange={(e) => setEditGpsStatus(e.target.value as any)}
                      className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs font-semibold focus:outline-none focus:border-amber-500 cursor-pointer">
                      <option value="moving">Sedang Bergerak (Jalan)</option>
                      <option value="parked">Parkir (Diam)</option>
                      <option value="offline">Offline / Sinyal Hilang</option>
                      <option value="uninstalled">Belum Terpasang</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Kontak Mesin (ACC)</label>
                    <select
                      value={editEngineStatus}
                      onChange={(e) => setEditEngineStatus(e.target.value as any)}
                      className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs font-semibold focus:outline-none focus:border-amber-500 cursor-pointer">
                      <option value="on">Mesin Hidup (ACC ON)</option>
                      <option value="off">Mesin Mati (ACC OFF)</option>
                    </select>
                  </div>
                </div>

                {editGpsStatus === "moving" && (
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Kecepatan Terkini (km/jam)</label>
                    <input
                      type="number"
                      value={editSpeed}
                      onChange={(e) => setEditSpeed(Number(e.target.value))}
                      placeholder="60"
                      className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs font-mono font-bold focus:outline-none focus:border-amber-500"
                    />
                  </div>
                )}
              </div>

              {/* Bagian 3: Lokasi & Koordinat Terakhir */}
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-extrabold text-slate-900 block text-xs">
                    3. Lokasi & Koordinat Peta
                  </span>
                  <div className="flex flex-wrap items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setPresetLocation("Pool Utama Caruhun, Jl. Raya Pajajaran, Bogor", -6.595024, 106.805541)}
                      className="px-2 py-0.5 rounded bg-slate-200/80 hover:bg-slate-300 text-[10px] font-bold text-slate-700 cursor-pointer">
                      Pool Bogor
                    </button>
                    <button
                      type="button"
                      onClick={() => setPresetLocation("Jl. Asia Afrika, Kota Bandung, Jawa Barat", -6.921851, 107.606954)}
                      className="px-2 py-0.5 rounded bg-slate-200/80 hover:bg-slate-300 text-[10px] font-bold text-slate-700 cursor-pointer">
                      Bandung
                    </button>
                    <button
                      type="button"
                      onClick={() => setPresetLocation("Jl. Malioboro, Kota Yogyakarta, DIY", -7.792576, 110.365843)}
                      className="px-2 py-0.5 rounded bg-slate-200/80 hover:bg-slate-300 text-[10px] font-bold text-slate-700 cursor-pointer">
                      Yogyakarta
                    </button>
                    <button
                      type="button"
                      onClick={() => setPresetLocation("Tunjungan Plaza, Kota Surabaya, Jawa Timur", -7.262271, 112.739367)}
                      className="px-2 py-0.5 rounded bg-slate-200/80 hover:bg-slate-300 text-[10px] font-bold text-slate-700 cursor-pointer">
                      Surabaya
                    </button>
                    <button
                      type="button"
                      onClick={() => setPresetLocation("Bypass Ngurah Rai, Kuta, Bali", -8.722138, 115.176385)}
                      className="px-2 py-0.5 rounded bg-slate-200/80 hover:bg-slate-300 text-[10px] font-bold text-slate-700 cursor-pointer">
                      Bali
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Nama Jalan / Area Terakhir</label>
                  <input
                    type="text"
                    value={editLocationName}
                    onChange={(e) => setEditLocationName(e.target.value)}
                    placeholder="Contoh: Jl. Raya Pajajaran No. 45, Bogor"
                    className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs focus:outline-none focus:border-amber-500"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Latitude</label>
                    <input
                      type="number"
                      step="any"
                      value={editLat}
                      onChange={(e) => setEditLat(Number(e.target.value))}
                      className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs font-mono font-bold focus:outline-none focus:border-amber-500"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Longitude</label>
                    <input
                      type="number"
                      step="any"
                      value={editLng}
                      onChange={(e) => setEditLng(Number(e.target.value))}
                      className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs font-mono font-bold focus:outline-none focus:border-amber-500"
                    />
                  </div>
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setEditingVehicle(null)}
                className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer">
                Batal
              </button>
              <button
                type="button"
                onClick={handleSaveEdit}
                disabled={isSubmitting}
                className="px-5 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50 shadow-sm">
                {isSubmitting ? "Menyimpan Data..." : "Simpan Data & GPS"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function TrackingSkeleton() {
  return (
    <div className="w-full min-h-screen p-6 lg:p-8 space-y-6 animate-pulse">
      <div className="h-24 bg-white rounded-2xl border border-slate-200" />
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        {[1, 2, 3, 4, 5].map((i) => (
          <div key={i} className="h-20 bg-white rounded-2xl border border-slate-200" />
        ))}
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 h-[460px] bg-white rounded-3xl border border-slate-200" />
        <div className="lg:col-span-5 h-[460px] bg-white rounded-3xl border border-slate-200" />
      </div>
    </div>
  );
}
