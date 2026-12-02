"use client";

import React, { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { enqueueOfflineRequest, isNetworkOfflineError } from "@/lib/offline-db";

interface DepartureDetail {
  id: string;
  bookingCode: string;
  status: string;
  statusLabel: string;
  serviceType: string;
  departureTime: string;
  startDate: string;
  endDate: string;
  duration: string;
  destination: string;
  price: number;
  paidAmount: number;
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
    transmission: string;
    fuelType: string;
  };
}

const CHECKLIST_ITEMS = [
  { key: "stnk", label: "STNK & Pajak Kendaraan Asli" },
  { key: "kunci", label: "Kunci Utama & Cadangan" },
  { key: "dongkrak", label: "Dongkrak & Kunci Roda" },
  { key: "ban_serep", label: "Ban Serep / Pompa Darurat" },
  { key: "perlengkapan", label: "Karpet, P3K & Segitiga Pengaman" },
];

const STEPS = [
  { num: 1, title: "Foto BBM Awal" },
  { num: 2, title: "Video Kondisi Bodi" },
  { num: 3, title: "Ceklis Kelengkapan" },
  { num: 4, title: "Foto Serah Terima" },
  { num: 5, title: "Status Pembayaran" },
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

export default function DepartureProcessPage() {
  const params = useParams();
  const router = useRouter();
  const qc = useQueryClient();
  const bookingId = (params?.detail as string) || "";

  const { data: booking, isLoading, isError } = useQuery<DepartureDetail>({
    queryKey: ["admin", "departure", bookingId],
    queryFn: async () => {
      const res = await api.get<DepartureDetail>(`/admin/departures/${bookingId}`);
      return res.data;
    },
    enabled: Boolean(bookingId),
    retry: 1,
  });

  const [currentStep, setCurrentStep] = useState<number>(1);

  // Langkah 1: Foto BBM Awal (fokus range jarak tempuh di speedometer)
  const [fuelPhoto, setFuelPhoto] = useState<string | null>(null);
  const [fuelRangeKm, setFuelRangeKm] = useState<string>("");

  // Langkah 2: Video Kondisi Bodi (minimal 1 menit / 60 detik)
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [videoPreviewUrl, setVideoPreviewUrl] = useState<string | null>(null);
  const [videoDurationSec, setVideoDurationSec] = useState<number | null>(null);
  const [videoError, setVideoError] = useState<string | null>(null);

  // Langkah 3: Ceklis Kelengkapan bersama customer
  const [checklist, setChecklist] = useState<Record<string, boolean>>({
    stnk: false,
    kunci: false,
    dongkrak: false,
    ban_serep: false,
    perlengkapan: false,
  });

  // Langkah 4: Foto Serah Terima customer di depan kendaraan
  const [handoverPhoto, setHandoverPhoto] = useState<string | null>(null);
  const [conditionNotes, setConditionNotes] = useState<string>("");

  // Langkah 5: Status Pembayaran Awal
  const [paymentChoice, setPaymentChoice] = useState<"paid" | "unpaid">("paid");
  const [paidAmountInput, setPaidAmountInput] = useState<number>(0);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitSuccess, setSubmitSuccess] = useState<string | null>(null);

  useEffect(() => {
    if (booking) {
      setPaymentChoice(booking.paymentStatus === "paid" ? "paid" : "unpaid");
      setPaidAmountInput(booking.paidAmount || 0);
    }
  }, [booking]);

  useEffect(() => {
    return () => {
      if (videoPreviewUrl) URL.revokeObjectURL(videoPreviewUrl);
    };
  }, [videoPreviewUrl]);

  const totalPrice = booking?.price || 0;
  const remainingAmount = useMemo(() => {
    if (paymentChoice === "paid") return 0;
    return Math.max(0, totalPrice - paidAmountInput);
  }, [paymentChoice, totalPrice, paidAmountInput]);

  // Validasi per langkah
  const step1Done = Boolean(fuelPhoto);
  const step2Done = Boolean(videoFile) && (videoDurationSec === null || videoDurationSec >= 60);
  const step3Done = CHECKLIST_ITEMS.every((item) => checklist[item.key]);
  const step4Done = Boolean(handoverPhoto);
  const step5Done = paymentChoice === "paid" || paidAmountInput >= 0;

  const allStepsDone = step1Done && step2Done && step3Done && step4Done && step5Done;

  const handleVideoSelect = (file: File | null) => {
    setVideoError(null);
    setVideoDurationSec(null);
    if (videoPreviewUrl) URL.revokeObjectURL(videoPreviewUrl);

    if (!file) {
      setVideoFile(null);
      setVideoPreviewUrl(null);
      return;
    }

    const url = URL.createObjectURL(file);
    setVideoFile(file);
    setVideoPreviewUrl(url);

    const videoEl = document.createElement("video");
    videoEl.preload = "metadata";
    videoEl.onloadedmetadata = () => {
      const dur = Math.round(videoEl.duration || 0);
      setVideoDurationSec(dur);
      if (dur < 60) {
        setVideoError(`Durasi video hanya ${dur} detik. SOP mewajibkan video kondisi bodi minimal 1 menit (60 detik).`);
      }
    };
    videoEl.onerror = () => {
      setVideoDurationSec(null);
    };
    videoEl.src = url;
  };

  const handleSubmitJalan = async () => {
    if (!allStepsDone || !booking) return;
    setIsSubmitting(true);
    setSubmitError(null);

    try {
      const formData = new FormData();
      formData.append("fuel_photo", fuelPhoto || "");
      formData.append("fuel_range_km", fuelRangeKm);
      if (videoFile) {
        formData.append("body_video", videoFile);
        formData.append("body_video_name", videoFile.name);
      }
      if (videoDurationSec !== null) {
        formData.append("body_video_duration", String(videoDurationSec));
      }
      formData.append("checklist", JSON.stringify(checklist));
      formData.append("handover_photo", handoverPhoto || "");
      formData.append("condition_notes", conditionNotes);
      formData.append("payment_status", paymentChoice);
      formData.append("paid_amount", String(paymentChoice === "paid" ? totalPrice : paidAmountInput));

      await api.post(`/admin/departures/${booking.id}/checkout`, formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });

      qc.invalidateQueries({ queryKey: ["admin", "departures"] });
      qc.invalidateQueries({ queryKey: ["admin", "dashboard"] });
      setSubmitSuccess("SOP 5 Langkah selesai! Status kendaraan kini resmi Jalan (Dalam Perjalanan).");

      setTimeout(() => {
        router.push("/admin/departures");
      }, 1400);
    } catch (err: any) {
      if (isNetworkOfflineError(err)) {
        await enqueueOfflineRequest({
          type: "departure",
          title: `Keberangkatan ${booking.vehicle.plateNumber}`,
          endpoint: `/admin/departures/${booking.id}/checkout`,
          method: "POST",
          isMultipart: true,
          payload: {
            fuel_photo: fuelPhoto || "",
            fuel_range_km: fuelRangeKm,
            body_video: videoFile || null,
            body_video_name: videoFile?.name || "",
            body_video_duration: videoDurationSec !== null ? String(videoDurationSec) : "",
            checklist: JSON.stringify(checklist),
            handover_photo: handoverPhoto || "",
            condition_notes: conditionNotes,
            payment_status: paymentChoice,
            paid_amount: String(paymentChoice === "paid" ? totalPrice : paidAmountInput),
          },
        });
        setSubmitSuccess("Mode Offline: Data keberangkatan disimpan di HP dan otomatis terkirim saat sinyal kembali!");
        setTimeout(() => router.push("/admin/departures"), 1800);
      } else {
        setSubmitError(err?.response?.data?.message || "Gagal memproses keberangkatan unit.");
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

  if (isError || !booking) {
    return (
      <div className="p-8 max-w-lg mx-auto text-center space-y-4">
        <p className="text-sm font-bold text-rose-600">Data keberangkatan tidak ditemukan.</p>
        <Link href="/admin/departures" className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold">
          Kembali
        </Link>
      </div>
    );
  }

  return (
    <div className="w-full font-body-md text-slate-800 antialiased bg-slate-50/50 min-h-screen p-6 lg:p-8">
      <div className="max-w-4xl mx-auto space-y-6">
        {/* Header Info Unit */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs text-slate-400 mb-1 font-medium">
              <Link href="/admin/departures" className="hover:text-amber-600">
                Keberangkatan Hari Ini
              </Link>
              <span>&rsaquo;</span>
              <span className="text-slate-800 font-bold">SOP Serah Terima Awal</span>
            </div>
            <h1 className="text-xl font-extrabold text-slate-900">
              {booking.vehicle.plateNumber} &mdash; {booking.vehicle.name}
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Penyewa: <strong className="text-slate-800">{booking.customer.name}</strong> ({booking.customer.phone}) &bull;{" "}
              {booking.serviceType} &bull; {booking.departureTime}
            </p>
          </div>
          <Link
            href="/admin/departures"
            className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold self-start sm:self-auto">
            Kembali
          </Link>
        </div>

        {/* Stepper 5 Langkah Wajib Berurutan */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-2xs">
          <div className="grid grid-cols-5 gap-2">
            {STEPS.map((s) => {
              const isDone =
                (s.num === 1 && step1Done) ||
                (s.num === 2 && step2Done) ||
                (s.num === 3 && step3Done) ||
                (s.num === 4 && step4Done) ||
                (s.num === 5 && allStepsDone);
              const isActive = currentStep === s.num;
              const isUnlocked =
                s.num === 1 ||
                (s.num === 2 && step1Done) ||
                (s.num === 3 && step1Done && step2Done) ||
                (s.num === 4 && step1Done && step2Done && step3Done) ||
                (s.num === 5 && step1Done && step2Done && step3Done && step4Done);

              return (
                <button
                  key={s.num}
                  type="button"
                  disabled={!isUnlocked}
                  onClick={() => isUnlocked && setCurrentStep(s.num)}
                  className={`p-2.5 rounded-xl border text-left transition-all ${
                    isActive
                      ? "bg-amber-50 border-amber-500 ring-2 ring-amber-500/20"
                      : isDone
                        ? "bg-emerald-50 border-emerald-200"
                        : isUnlocked
                          ? "bg-white border-slate-200 hover:bg-slate-50"
                          : "bg-slate-50 border-slate-100 opacity-50 cursor-not-allowed"
                  }`}>
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-extrabold uppercase text-slate-500">Langkah {s.num}</span>
                    {isDone && (
                      <span className="material-symbols-outlined text-[14px] text-emerald-600">check_circle</span>
                    )}
                  </div>
                  <div className="text-xs font-bold text-slate-900 mt-0.5 truncate">{s.title}</div>
                </button>
              );
            })}
          </div>
        </div>

        {submitError && (
          <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold">
            {submitError}
          </div>
        )}
        {submitSuccess && (
          <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold">
            {submitSuccess}
          </div>
        )}

        {/* Konten Langkah Aktif */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-2xs space-y-5">
          {/* LANGKAH 1: FOTO BBM AWAL */}
          {currentStep === 1 && (
            <div className="space-y-4">
              <div>
                <h2 className="text-base font-extrabold text-slate-900">1. Foto BBM Awal (Indikator & Range Speedometer)</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Unggah foto indikator bensin dengan fokus pada angka <strong>range jarak tempuh</strong> di speedometer.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
                <label className="flex flex-col items-center justify-center p-6 rounded-2xl border-2 border-dashed border-amber-300 bg-amber-50/40 hover:bg-amber-50 cursor-pointer text-center space-y-2">
                  <span className="material-symbols-outlined text-3xl text-amber-600">local_gas_station</span>
                  <span className="text-xs font-bold text-slate-800">
                    {fuelPhoto ? "Ganti Foto BBM Awal" : "Unggah Foto Indikator BBM *"}
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      if (f) setFuelPhoto(await fileToBase64(f));
                    }}
                  />
                </label>

                {fuelPhoto && (
                  <img
                    src={fuelPhoto}
                    alt="Preview BBM Awal"
                    className="w-full h-44 object-cover rounded-2xl border border-slate-200"
                  />
                )}
              </div>

              <div className="max-w-xs text-xs">
                <label className="block font-bold text-slate-700 mb-1">Angka Range Jarak Tempuh (Opsional)</label>
                <input
                  type="text"
                  value={fuelRangeKm}
                  onChange={(e) => setFuelRangeKm(e.target.value)}
                  placeholder="Contoh: 420 km"
                  className="w-full h-10 px-3 rounded-xl bg-slate-50 border border-slate-200 font-semibold"
                />
              </div>

              <div className="flex justify-end pt-2">
                <button
                  type="button"
                  disabled={!step1Done}
                  onClick={() => setCurrentStep(2)}
                  className="px-5 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-extrabold disabled:opacity-40 cursor-pointer">
                  Lanjut ke Langkah 2 &rarr;
                </button>
              </div>
            </div>
          )}

          {/* LANGKAH 2: VIDEO KONDISI BODI (MINIMAL 1 MENIT) */}
          {currentStep === 2 && (
            <div className="space-y-4">
              <div>
                <h2 className="text-base font-extrabold text-slate-900">2. Video Kondisi Bodi Menyeluruh (Minimal 1 Menit)</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Rekam video keliling bodi mobil minimal <strong>60 detik (1 menit)</strong> untuk dokumentasi kondisi fisik awal.
                </p>
              </div>

              <label className="flex flex-col items-center justify-center p-6 rounded-2xl border-2 border-dashed border-sky-300 bg-sky-50/40 hover:bg-sky-50 cursor-pointer text-center space-y-2">
                <span className="material-symbols-outlined text-3xl text-sky-600">videocam</span>
                <span className="text-xs font-bold text-slate-800">
                  {videoFile ? `Terpilih: ${videoFile.name}` : "Pilih / Unggah Video Kondisi Bodi *"}
                </span>
                {videoDurationSec !== null && (
                  <span
                    className={`text-xs font-extrabold ${
                      videoDurationSec >= 60 ? "text-emerald-700" : "text-rose-600"
                    }`}>
                    Durasi terdeteksi: {videoDurationSec} detik {videoDurationSec >= 60 ? "(Memenuhi Syarat)" : "(Kurang dari 60 detik)"}
                  </span>
                )}
                <input
                  type="file"
                  accept="video/*"
                  className="hidden"
                  onChange={(e) => handleVideoSelect(e.target.files?.[0] || null)}
                />
              </label>

              {videoError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold">
                  {videoError}
                </div>
              )}

              {videoPreviewUrl && (
                <video src={videoPreviewUrl} controls className="w-full max-h-60 rounded-2xl border border-slate-200 bg-black" />
              )}

              <div className="flex justify-between pt-2">
                <button
                  type="button"
                  onClick={() => setCurrentStep(1)}
                  className="px-4 py-2.5 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold cursor-pointer">
                  &larr; Kembali
                </button>
                <button
                  type="button"
                  disabled={!step2Done}
                  onClick={() => setCurrentStep(3)}
                  className="px-5 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-extrabold disabled:opacity-40 cursor-pointer">
                  Lanjut ke Langkah 3 &rarr;
                </button>
              </div>
            </div>
          )}

          {/* LANGKAH 3: CEKLIS KELENGKAPAN BERSAMA CUSTOMER */}
          {currentStep === 3 && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-base font-extrabold text-slate-900">3. Ceklis Kelengkapan Kendaraan</h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Periksa dan centang seluruh daftar kelengkapan kendaraan bersama customer.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setChecklist({
                      stnk: true,
                      kunci: true,
                      dongkrak: true,
                      ban_serep: true,
                      perlengkapan: true,
                    })
                  }
                  className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-700 cursor-pointer">
                  Centang Semua
                </button>
              </div>

              <div className="space-y-2">
                {CHECKLIST_ITEMS.map((item) => (
                  <label
                    key={item.key}
                    className={`flex items-center gap-3 p-3.5 rounded-xl border cursor-pointer transition-all ${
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
                    <span className="text-xs font-bold">{item.label}</span>
                  </label>
                ))}
              </div>

              <div className="flex justify-between pt-2">
                <button
                  type="button"
                  onClick={() => setCurrentStep(2)}
                  className="px-4 py-2.5 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold cursor-pointer">
                  &larr; Kembali
                </button>
                <button
                  type="button"
                  disabled={!step3Done}
                  onClick={() => setCurrentStep(4)}
                  className="px-5 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-extrabold disabled:opacity-40 cursor-pointer">
                  Lanjut ke Langkah 4 &rarr;
                </button>
              </div>
            </div>
          )}

          {/* LANGKAH 4: FOTO SERAH TERIMA CUSTOMER DI DEPAN KENDARAAN */}
          {currentStep === 4 && (
            <div className="space-y-4">
              <div>
                <h2 className="text-base font-extrabold text-slate-900">4. Foto Serah Terima (Customer di Depan Kendaraan)</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Unggah foto customer berdiri di depan unit kendaraan sebagai bukti serah terima.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
                <label className="flex flex-col items-center justify-center p-6 rounded-2xl border-2 border-dashed border-emerald-300 bg-emerald-50/40 hover:bg-emerald-50 cursor-pointer text-center space-y-2">
                  <span className="material-symbols-outlined text-3xl text-emerald-600">photo_camera</span>
                  <span className="text-xs font-bold text-slate-800">
                    {handoverPhoto ? "Ganti Foto Serah Terima" : "Unggah Foto Serah Terima *"}
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      if (f) setHandoverPhoto(await fileToBase64(f));
                    }}
                  />
                </label>

                {handoverPhoto && (
                  <img
                    src={handoverPhoto}
                    alt="Preview Serah Terima"
                    className="w-full h-44 object-cover rounded-2xl border border-slate-200"
                  />
                )}
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Catatan Kondisi Awal (Opsional)</label>
                <input
                  type="text"
                  value={conditionNotes}
                  onChange={(e) => setConditionNotes(e.target.value)}
                  placeholder="Contoh: Bodi mulus, AC dingin, unit bersih"
                  className="w-full h-10 px-3 rounded-xl bg-slate-50 border border-slate-200 text-xs font-medium"
                />
              </div>

              <div className="flex justify-between pt-2">
                <button
                  type="button"
                  onClick={() => setCurrentStep(3)}
                  className="px-4 py-2.5 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold cursor-pointer">
                  &larr; Kembali
                </button>
                <button
                  type="button"
                  disabled={!step4Done}
                  onClick={() => setCurrentStep(5)}
                  className="px-5 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-extrabold disabled:opacity-40 cursor-pointer">
                  Lanjut ke Langkah 5 &rarr;
                </button>
              </div>
            </div>
          )}

          {/* LANGKAH 5: STATUS PEMBAYARAN AWAL & TOMBOL JALAN */}
          {currentStep === 5 && (
            <div className="space-y-4">
              <div>
                <h2 className="text-base font-extrabold text-slate-900">5. Status Pembayaran Awal</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Pilih status pembayaran saat serah terima sebelum memberangkatkan unit.
                </p>
              </div>

              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 flex items-center justify-between text-xs">
                <span className="font-bold text-slate-600">Total Tagihan Sewa</span>
                <span className="text-base font-extrabold text-slate-900">{formatRupiah(totalPrice)}</span>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setPaymentChoice("paid");
                    setPaidAmountInput(totalPrice);
                  }}
                  className={`p-3.5 rounded-xl border font-extrabold cursor-pointer ${
                    paymentChoice === "paid"
                      ? "bg-emerald-600 text-white border-emerald-700"
                      : "bg-white text-slate-700 border-slate-200"
                  }`}>
                  Lunas
                </button>
                <button
                  type="button"
                  onClick={() => setPaymentChoice("unpaid")}
                  className={`p-3.5 rounded-xl border font-extrabold cursor-pointer ${
                    paymentChoice === "unpaid"
                      ? "bg-rose-600 text-white border-rose-700"
                      : "bg-white text-slate-700 border-slate-200"
                  }`}>
                  Belum Lunas (DP / Sebagian)
                </button>
              </div>

              {paymentChoice === "unpaid" && (
                <div className="p-4 rounded-2xl bg-rose-50/60 border border-rose-200 space-y-3 text-xs">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Nominal yang Baru Dibayarkan</label>
                    <div className="relative flex items-center">
                      <span className="absolute left-3 font-bold text-slate-400 select-none">Rp</span>
                      <input
                        type="text"
                        inputMode="numeric"
                        value={paidAmountInput.toLocaleString("id-ID")}
                        onChange={(e) => {
                          const raw = e.target.value.replace(/\D/g, "");
                          setPaidAmountInput(raw === "" ? 0 : Number(raw));
                        }}
                        className="w-full h-10 pl-9 pr-3 rounded-xl bg-white border border-rose-200 font-mono font-extrabold text-slate-900"
                      />
                    </div>
                  </div>
                  <div className="flex items-center justify-between pt-1">
                    <span className="font-bold text-rose-800">Sisa Tagihan Otomatis:</span>
                    <span className="text-sm font-extrabold text-rose-700">{formatRupiah(remainingAmount)}</span>
                  </div>
                </div>
              )}

              <div className="flex justify-between pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setCurrentStep(4)}
                  className="px-4 py-2.5 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold cursor-pointer">
                  &larr; Kembali
                </button>
                <button
                  type="button"
                  disabled={!allStepsDone || isSubmitting}
                  onClick={handleSubmitJalan}
                  className="px-7 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-extrabold shadow-md disabled:opacity-40 cursor-pointer flex items-center gap-2">
                  <span className="material-symbols-outlined text-[18px]">directions_car</span>
                  <span>{isSubmitting ? "Memproses..." : "Jalan"}</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
