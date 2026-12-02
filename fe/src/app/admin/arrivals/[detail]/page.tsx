"use client";

import React, { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { enqueueOfflineRequest, isNetworkOfflineError } from "@/lib/offline-db";

interface ArrivalDetailResponse {
  id: string;
  bookingCode: string;
  status: string;
  statusLabel: string;
  serviceType: string;
  arrivalTimeFormatted: string;
  price: number;
  paidAmount: number;
  remainingAmount: number;
  paymentStatus: "paid" | "unpaid";
  customer: {
    id: string | null;
    name: string;
    phone: string;
  };
  vehicle: {
    id: string | null;
    name: string;
    plateNumber: string;
  };
  departure: {
    odometer: number;
    fuelLevel: number;
    fuelPhoto?: string | null;
    fuelRangeKm?: string | null;
    handedAt?: string | null;
  };
}

const CHECKLIST_ITEMS = [
  { key: "stnkAda", label: "STNK & Pajak Kendaraan Asli" },
  { key: "kunciLengkap", label: "Kunci Utama & Cadangan" },
  { key: "dongkrak", label: "Dongkrak & Kunci Roda" },
  { key: "banUtuh", label: "Ban Serep & Kondisi Ban Aman" },
  { key: "interiorBersih", label: "Karpet, P3K & Segitiga Pengaman" },
];

function formatRupiah(val: number): string {
  return "Rp " + Number(val || 0).toLocaleString("id-ID");
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = (err) => reject(err);
  });
}

export default function ArrivalReturnProcessPage() {
  const params = useParams();
  const router = useRouter();
  const qc = useQueryClient();
  const bookingId = (params?.detail as string) || "";

  const { data: detail, isLoading, isError } = useQuery<ArrivalDetailResponse>({
    queryKey: ["admin", "arrival", bookingId],
    queryFn: async () => {
      const res = await api.get<ArrivalDetailResponse>(`/admin/arrivals/${bookingId}`);
      return res.data;
    },
    enabled: Boolean(bookingId),
    retry: 1,
  });

  // 1. Foto BBM Akhir (pembanding range dengan kondisi awal)
  const [fuelPhotoEnd, setFuelPhotoEnd] = useState<string | null>(null);
  const [fuelRangeKmEnd, setFuelRangeKmEnd] = useState<string>("");

  // 2. Status Kondisi Bodi (Mulus vs Tidak Mulus / Ada Baret)
  const [conditionStatus, setConditionStatus] = useState<"ok" | "damaged">("ok");
  const [damagePhoto, setDamagePhoto] = useState<string | null>(null);
  const [damageDescription, setDamageDescription] = useState<string>("");

  // 3. Ceklis Kelengkapan
  const [checklist, setChecklist] = useState<Record<string, boolean>>({
    stnkAda: false,
    kunciLengkap: false,
    dongkrak: false,
    banUtuh: false,
    interiorBersih: false,
  });

  // 4. Input KM Akhir
  const [odometerEnd, setOdometerEnd] = useState<number>(0);

  // 5. Verifikasi Pelunasan
  const [paidTotal, setPaidTotal] = useState<number>(0);
  const [confirmUnpaidAck, setConfirmUnpaidAck] = useState<boolean>(false);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    if (detail) {
      setOdometerEnd(detail.departure?.odometer || 0);
      setPaidTotal(detail.paidAmount || 0);
    }
  }, [detail]);

  const totalPrice = detail?.price || 0;
  const remainingAmount = useMemo(() => Math.max(0, totalPrice - paidTotal), [totalPrice, paidTotal]);
  const isInitiallyUnpaid = detail?.paymentStatus === "unpaid" && (detail?.remainingAmount || 0) > 0;

  // Validasi 5 input wajib sebelum status mobil dikembalikan menjadi Tersedia (Ready)
  const isStep1Valid = Boolean(fuelPhotoEnd);
  const isStep2Valid =
    conditionStatus === "ok" || (Boolean(damagePhoto) && damageDescription.trim().length > 0);
  const isStep3Valid = CHECKLIST_ITEMS.every((item) => checklist[item.key]);
  const isStep4Valid = odometerEnd > 0;
  const isStep5Valid = remainingAmount === 0 || confirmUnpaidAck;

  const canSubmit = isStep1Valid && isStep2Valid && isStep3Valid && isStep4Valid && isStep5Valid;

  const handleSubmitReturn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit || !detail) return;

    setIsSubmitting(true);
    setErrorMsg(null);

    const payload = {
      fuel_photo_end: fuelPhotoEnd,
      fuel_range_km_end: fuelRangeKmEnd,
      condition_status: conditionStatus,
      photo_damage: conditionStatus === "damaged" ? damagePhoto : null,
      damage_description: conditionStatus === "damaged" ? damageDescription.trim() : "",
      checklist,
      odometer: odometerEnd,
      paid_amount: paidTotal,
      payment_status: remainingAmount === 0 ? "paid" : "unpaid",
    };

    try {
      const res = await api.post(`/admin/arrivals/${detail.id}/checkin`, payload);

      qc.invalidateQueries({ queryKey: ["admin", "arrivals"] });
      qc.invalidateQueries({ queryKey: ["admin", "dashboard"] });
      qc.invalidateQueries({ queryKey: ["admin", "vehicles"] });

      setSuccessMsg(res.data?.message || "Pengembalian unit selesai. Status unit kembali Tersedia.");
      setTimeout(() => {
        router.push("/admin/arrivals");
      }, 1400);
    } catch (err: any) {
      if (isNetworkOfflineError(err)) {
        await enqueueOfflineRequest({
          type: "arrival",
          title: `Kedatangan ${detail.vehicle.plateNumber}`,
          endpoint: `/admin/arrivals/${detail.id}/checkin`,
          method: "POST",
          payload,
        });
        setSuccessMsg("Mode Offline: Data pengembalian disimpan di HP dan otomatis terkirim saat sinyal kembali!");
        setTimeout(() => router.push("/admin/arrivals"), 1800);
      } else {
        setErrorMsg(err?.response?.data?.message || "Gagal memproses pengembalian unit.");
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isLoading) {
    return (
      <div className="p-8 max-w-4xl mx-auto">
        <div className="h-96 bg-white rounded-2xl border border-slate-200 animate-pulse" />
      </div>
    );
  }

  if (isError || !detail) {
    return (
      <div className="p-8 max-w-lg mx-auto text-center space-y-4">
        <p className="text-sm font-bold text-rose-600">Data pengembalian tidak ditemukan.</p>
        <Link href="/admin/arrivals" className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold">
          Kembali
        </Link>
      </div>
    );
  }

  return (
    <div className="w-full font-body-md text-slate-800 antialiased bg-slate-50/50 min-h-screen p-6 lg:p-8">
      <div className="max-w-4xl mx-auto space-y-6">
        {/* Header */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs text-slate-400 mb-1 font-medium">
              <Link href="/admin/arrivals" className="hover:text-amber-600">
                Kedatangan & Pengembalian
              </Link>
              <span>&rsaquo;</span>
              <span className="text-slate-800 font-bold">SOP Pengembalian Unit</span>
            </div>
            <h1 className="text-xl font-extrabold text-slate-900">
              {detail.vehicle.plateNumber} &mdash; {detail.vehicle.name}
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Penyewa: <strong className="text-slate-800">{detail.customer.name}</strong> ({detail.customer.phone}) &bull;{" "}
              {detail.serviceType} &bull; {detail.arrivalTimeFormatted}
            </p>
          </div>

          <Link
            href="/admin/arrivals"
            className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold self-start sm:self-auto">
            Kembali
          </Link>
        </div>

        {/* Peringatan Penagihan Sisa Biaya Sewa (Jika Belum Lunas) */}
        {isInitiallyUnpaid && remainingAmount > 0 && (
          <div className="p-4 rounded-2xl bg-rose-50 border border-rose-300 flex items-start gap-3">
            <span className="material-symbols-outlined text-rose-600 text-2xl shrink-0">payments</span>
            <div className="text-xs space-y-1">
              <h3 className="font-extrabold text-rose-900 text-sm">
                Peringatan Penagihan: Pembayaran Belum Lunas!
              </h3>
              <p className="text-rose-800">
                Masih terdapat sisa tagihan sebesar{" "}
                <strong className="font-extrabold">{formatRupiah(remainingAmount)}</strong>. Lakukan penagihan kepada{" "}
                <strong>{detail.customer.name}</strong> pada Langkah 5 sebelum menyelesaikan pengembalian.
              </p>
            </div>
          </div>
        )}

        {errorMsg && (
          <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold">
            {errorMsg}
          </div>
        )}
        {successMsg && (
          <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold">
            {successMsg}
          </div>
        )}

        <form onSubmit={handleSubmitReturn} className="space-y-5">
          {/* 1. FOTO BBM AKHIR & PERBANDINGAN RANGE AWAL */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-2xs space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-sm font-extrabold text-slate-900">1. Foto BBM Akhir *</h2>
                <p className="text-xs text-slate-500">
                  Unggah foto indikator BBM untuk membandingkan range jarak tempuh saat kembali dengan kondisi awal.
                </p>
              </div>
              {isStep1Valid && (
                <span className="material-symbols-outlined text-emerald-600">check_circle</span>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Pembanding Kondisi Awal */}
              <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
                <span className="text-[11px] font-extrabold text-slate-500 uppercase">Pembanding: BBM Awal</span>
                {detail.departure?.fuelPhoto ? (
                  <img
                    src={detail.departure.fuelPhoto}
                    alt="BBM Awal"
                    className="w-full h-36 object-cover rounded-xl border border-slate-200"
                  />
                ) : (
                  <div className="h-36 rounded-xl bg-slate-100 flex items-center justify-center text-xs text-slate-400">
                    Tidak ada foto BBM awal
                  </div>
                )}
                <p className="text-xs text-slate-600 font-semibold">
                  Range Awal: <strong>{detail.departure?.fuelRangeKm || "-"}</strong> &bull; Odo Awal:{" "}
                  <strong>{(detail.departure?.odometer || 0).toLocaleString("id-ID")} km</strong>
                </p>
              </div>

              {/* Upload BBM Akhir */}
              <div className="space-y-3">
                <label className="flex flex-col items-center justify-center p-5 rounded-2xl border-2 border-dashed border-amber-300 bg-amber-50/40 hover:bg-amber-50 cursor-pointer text-center space-y-1.5">
                  <span className="material-symbols-outlined text-2xl text-amber-600">local_gas_station</span>
                  <span className="text-xs font-bold text-slate-800">
                    {fuelPhotoEnd ? "Ganti Foto BBM Akhir" : "Unggah Foto BBM Akhir *"}
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      if (f) setFuelPhotoEnd(await fileToBase64(f));
                    }}
                  />
                </label>

                {fuelPhotoEnd && (
                  <img
                    src={fuelPhotoEnd}
                    alt="BBM Akhir"
                    className="w-full h-28 object-cover rounded-xl border border-slate-200"
                  />
                )}

                <input
                  type="text"
                  value={fuelRangeKmEnd}
                  onChange={(e) => setFuelRangeKmEnd(e.target.value)}
                  placeholder="Range KM akhir di speedometer (opsional)"
                  className="w-full h-9 px-3 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold"
                />
              </div>
            </div>
          </div>

          {/* 2. STATUS KONDISI BODI */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-2xs space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-sm font-extrabold text-slate-900">2. Status Kondisi Bodi *</h2>
                <p className="text-xs text-slate-500">
                  Pilih Mulus atau Tidak Mulus (Ada Baret). Jika ada baret, wajib foto bagian baret dan isi deskripsi lokasi.
                </p>
              </div>
              {isStep2Valid && (
                <span className="material-symbols-outlined text-emerald-600">check_circle</span>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <button
                type="button"
                onClick={() => setConditionStatus("ok")}
                className={`p-3.5 rounded-xl border font-extrabold cursor-pointer transition-all ${
                  conditionStatus === "ok"
                    ? "bg-emerald-600 text-white border-emerald-700"
                    : "bg-slate-50 text-slate-700 border-slate-200"
                }`}>
                Mulus (Aman)
              </button>
              <button
                type="button"
                onClick={() => setConditionStatus("damaged")}
                className={`p-3.5 rounded-xl border font-extrabold cursor-pointer transition-all ${
                  conditionStatus === "damaged"
                    ? "bg-rose-600 text-white border-rose-700"
                    : "bg-slate-50 text-slate-700 border-slate-200"
                }`}>
                Tidak Mulus (Ada Baret)
              </button>
            </div>

            {conditionStatus === "damaged" && (
              <div className="p-4 rounded-2xl bg-rose-50/60 border border-rose-200 space-y-3 text-xs">
                <div>
                  <label className="block font-bold text-rose-900 mb-1">Deskripsi Singkat Lokasi Baret / Kerusakan *</label>
                  <input
                    type="text"
                    required
                    value={damageDescription}
                    onChange={(e) => setDamageDescription(e.target.value)}
                    placeholder="Contoh: Baret halus di bumper depan kanan ±10 cm"
                    className="w-full h-10 px-3 rounded-xl bg-white border border-rose-200 font-semibold"
                  />
                </div>

                <label className="flex flex-col items-center justify-center p-4 rounded-xl border-2 border-dashed border-rose-300 bg-white cursor-pointer text-center space-y-1">
                  <span className="material-symbols-outlined text-2xl text-rose-600">add_a_photo</span>
                  <span className="font-bold text-rose-900">
                    {damagePhoto ? "Ganti Foto Bagian Baret" : "Unggah Foto Bagian yang Baret *"}
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      if (f) setDamagePhoto(await fileToBase64(f));
                    }}
                  />
                </label>

                {damagePhoto && (
                  <img
                    src={damagePhoto}
                    alt="Foto Kerusakan"
                    className="w-full max-h-44 object-cover rounded-xl border border-rose-200"
                  />
                )}
              </div>
            )}
          </div>

          {/* 3. CEKLIS KELENGKAPAN */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-2xs space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-sm font-extrabold text-slate-900">3. Ceklis Kelengkapan Mobil *</h2>
                <p className="text-xs text-slate-500">Verifikasi ulang seluruh kelengkapan kendaraan saat kembali.</p>
              </div>
              <button
                type="button"
                onClick={() =>
                  setChecklist({
                    stnkAda: true,
                    kunciLengkap: true,
                    dongkrak: true,
                    banUtuh: true,
                    interiorBersih: true,
                  })
                }
                className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-700 cursor-pointer">
                Centang Semua
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {CHECKLIST_ITEMS.map((item) => (
                <label
                  key={item.key}
                  className={`flex items-center gap-2.5 p-3 rounded-xl border cursor-pointer text-xs font-bold ${
                    checklist[item.key]
                      ? "bg-emerald-50/70 border-emerald-300 text-emerald-950"
                      : "bg-slate-50 border-slate-200 text-slate-700"
                  }`}>
                  <input
                    type="checkbox"
                    checked={Boolean(checklist[item.key])}
                    onChange={(e) => setChecklist({ ...checklist, [item.key]: e.target.checked })}
                    className="w-4 h-4 accent-emerald-600"
                  />
                  <span>{item.label}</span>
                </label>
              ))}
            </div>
          </div>

          {/* 4. INPUT KM AKHIR */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-2xs space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-sm font-extrabold text-slate-900">4. Input KM Akhir (Odometer Terbaru) *</h2>
                <p className="text-xs text-slate-500">
                  Masukkan angka odometer terbaru saat mobil pulang (akan memperbarui KM kendaraan).
                </p>
              </div>
              {isStep4Valid && (
                <span className="material-symbols-outlined text-emerald-600">check_circle</span>
              )}
            </div>

            <div className="max-w-xs relative flex items-center">
              <input
                type="text"
                inputMode="numeric"
                required
                value={odometerEnd.toLocaleString("id-ID")}
                onChange={(e) => {
                  const raw = e.target.value.replace(/\D/g, "");
                  setOdometerEnd(raw === "" ? 0 : Number(raw));
                }}
                className="w-full h-11 pl-3.5 pr-12 rounded-xl bg-slate-50 border border-slate-200 font-mono text-sm font-extrabold text-slate-900 focus:bg-white focus:outline-none focus:border-amber-600"
              />
              <span className="absolute right-3.5 text-xs font-bold text-slate-400">KM</span>
            </div>
          </div>

          {/* 5. VERIFIKASI PELUNASAN */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-2xs space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-sm font-extrabold text-slate-900">5. Verifikasi Pelunasan Pembayaran *</h2>
                <p className="text-xs text-slate-500">Pastikan sisa biaya sewa ditagih / tercatat sebelum unit selesai diproses.</p>
              </div>
              <span
                className={`px-3 py-1 rounded-full text-xs font-extrabold border ${
                  remainingAmount === 0
                    ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                    : "bg-rose-50 text-rose-700 border-rose-200"
                }`}>
                {remainingAmount === 0 ? "Lunas" : `Sisa Tagihan: ${formatRupiah(remainingAmount)}`}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-4 rounded-2xl bg-slate-50 border border-slate-200 text-xs">
              <div>
                <span className="text-slate-500 font-semibold block">Total Tagihan</span>
                <span className="text-sm font-extrabold text-slate-900">{formatRupiah(totalPrice)}</span>
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Total Dibayar Saat Ini</label>
                <div className="relative flex items-center">
                  <span className="absolute left-3 font-bold text-slate-400 select-none">Rp</span>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={paidTotal.toLocaleString("id-ID")}
                    onChange={(e) => {
                      const raw = e.target.value.replace(/\D/g, "");
                      setPaidTotal(raw === "" ? 0 : Number(raw));
                    }}
                    className="w-full h-9 pl-9 pr-3 rounded-xl bg-white border border-slate-200 font-mono font-bold text-slate-900"
                  />
                </div>
              </div>
              <div className="flex items-end">
                {remainingAmount > 0 && (
                  <button
                    type="button"
                    onClick={() => setPaidTotal(totalPrice)}
                    className="w-full h-9 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs cursor-pointer">
                    Lunasi Sekarang
                  </button>
                )}
              </div>
            </div>

            {remainingAmount > 0 && (
              <label className="flex items-center gap-2.5 p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-bold text-rose-900 cursor-pointer">
                <input
                  type="checkbox"
                  checked={confirmUnpaidAck}
                  onChange={(e) => setConfirmUnpaidAck(e.target.checked)}
                  className="w-4 h-4 accent-rose-600"
                />
                <span>
                  Saya sudah mengonfirmasi penagihan sisa tagihan ({formatRupiah(remainingAmount)}) ke penyewa dan tetap lanjut menyelesaikan pengembalian.
                </span>
              </label>
            )}
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            <Link
              href="/admin/arrivals"
              className="px-5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold">
              Batal
            </Link>
            <button
              type="submit"
              disabled={!canSubmit || isSubmitting}
              className="px-6 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold shadow-md disabled:opacity-40 cursor-pointer">
              {isSubmitting
                ? "Menyimpan..."
                : conditionStatus === "damaged"
                  ? "Simpan Pengembalian (Arahkan ke Bengkel)"
                  : "Selesaikan & Kembalikan Status Tersedia"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
