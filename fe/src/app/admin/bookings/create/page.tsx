"use client";

import React, { useState, useMemo, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { enqueueOfflineRequest, isNetworkOfflineError } from "@/lib/offline-db";
import { useBookingFormOptions, BookingVehicleOption } from "@/lib/use-bookings";

type ServiceType = "LK" | "Driver" | "Bandara";
type CustomerCategory = "CTN" | "RTR";
type PackageType = "12_jam" | "harian" | "mingguan" | "bulanan" | "bandara";
type AirportRoute = "cgk" | "hlp" | "whoosh";

function getTodayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function calcInclusiveDays(startDate: string, endDate: string): number {
  if (!startDate || !endDate) return 1;
  const s = new Date(`${startDate}T00:00:00`);
  const e = new Date(`${endDate}T00:00:00`);
  const diff = Math.round((e.getTime() - s.getTime()) / (1000 * 60 * 60 * 24));
  // Logika Inklusif: tanggal 24 s.d. 26 = (26 - 24) + 1 = 3 hari; minimal 1 hari
  return Math.max(1, diff + 1);
}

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

function normalizeWaPhone(phone: string): string {
  const digits = (phone || "").replace(/\D/g, "");
  if (digits.startsWith("0")) return "62" + digits.slice(1);
  return digits;
}

export default function CreateBookingPage() {
  const router = useRouter();
  const qc = useQueryClient();
  const { data: options, isLoading } = useBookingFormOptions();

  const today = useMemo(() => getTodayIso(), []);

  // 1. Kategori Penyewa & Layanan
  const [customerCategory, setCustomerCategory] = useState<CustomerCategory>("CTN");
  const [serviceType, setServiceType] = useState<ServiceType>("LK");

  // 2. Alur Pelanggan (Lepas Kunci: Baru vs Lama; Driver/Bandara: langsung tanpa form dokumen)
  const [customerMode, setCustomerMode] = useState<"existing" | "new">("new");
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>("");
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  // Foto Dokumen Survei (Wajib & Opsional untuk Karhun Lepas Kunci Pelanggan Baru)
  const [ktpPhoto, setKtpPhoto] = useState<string | null>(null);
  const [kkPhoto, setKkPhoto] = useState<string | null>(null);
  const [simPhoto, setSimPhoto] = useState<string | null>(null);
  const [housePhoto, setHousePhoto] = useState<string | null>(null);
  const [employeeIdPhoto, setEmployeeIdPhoto] = useState<string | null>(null);
  const [utilityBillPhoto, setUtilityBillPhoto] = useState<string | null>(null);
  const [houseOwnershipPhoto, setHouseOwnershipPhoto] = useState<string | null>(null);

  // 3. Unit, Paket Tarif, & Jadwal
  const [selectedVehicleId, setSelectedVehicleId] = useState<string>("");
  const [packageType, setPackageType] = useState<PackageType>("harian");
  const [airportRoute, setAirportRoute] = useState<AirportRoute>("cgk");
  const [startDate, setStartDate] = useState<string>(today);
  const [startTime, setStartTime] = useState<string>("08:00");
  const [endDate, setEndDate] = useState<string>(today);
  const [endTime, setEndTime] = useState<string>("20:00");

  // 4. Biaya & Pembayaran
  const [manualPrice, setManualPrice] = useState<number | null>(null);
  const [paidAmount, setPaidAmount] = useState<number>(0);
  const [notes, setNotes] = useState<string>("");

  // 5. Status Submit & WhatsApp Confirmation
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [createdSummary, setCreatedSummary] = useState<{
    phone: string;
    message: string;
  } | null>(null);

  const vehicles = useMemo(() => options?.vehicles || [], [options?.vehicles]);
  const customers = useMemo(() => options?.customers || [], [options?.customers]);
  const officialWa = useMemo(() => {
    if (typeof window !== "undefined") {
      return localStorage.getItem("caruhun_official_wa") || options?.official_whatsapp || "6281111882026";
    }
    return options?.official_whatsapp || "6281111882026";
  }, [options?.official_whatsapp]);

  useEffect(() => {
    if (!selectedVehicleId && vehicles.length > 0) {
      setSelectedVehicleId(vehicles[0].id);
    }
  }, [vehicles, selectedVehicleId]);

  useEffect(() => {
    if (serviceType === "Bandara") {
      setPackageType("bandara");
    } else if (packageType === "bandara") {
      setPackageType("harian");
    }
  }, [serviceType, packageType]);

  const selectedVehicle: BookingVehicleOption | undefined = useMemo(
    () => vehicles.find((v) => v.id === selectedVehicleId),
    [vehicles, selectedVehicleId]
  );

  const selectedCustomerObj = useMemo(
    () => customers.find((c) => c.id === selectedCustomerId),
    [customers, selectedCustomerId]
  );

  // Durasi Inklusif (minimal 1 hari)
  const durationDays = useMemo(() => calcInclusiveDays(startDate, endDate), [startDate, endDate]);

  // Hitung Total Biaya Otomatis dari Tarif Database
  const autoPrice = useMemo(() => {
    if (!selectedVehicle) return 0;

    if (serviceType === "Bandara" || packageType === "bandara") {
      if (airportRoute === "cgk") return selectedVehicle.airport_cgk || selectedVehicle.driver_price_12h || selectedVehicle.daily_price;
      if (airportRoute === "hlp") return selectedVehicle.airport_hlp || selectedVehicle.driver_price_12h || selectedVehicle.daily_price;
      return selectedVehicle.airport_whoosh || selectedVehicle.driver_price_12h || selectedVehicle.daily_price;
    }

    if (packageType === "12_jam") {
      const rate12 =
        serviceType === "Driver"
          ? selectedVehicle.driver_price_12h || selectedVehicle.daily_price
          : selectedVehicle.price_12h || selectedVehicle.daily_price;
      return rate12 * Math.max(1, durationDays);
    }

    if (packageType === "bulanan") {
      const monthlyRate = selectedVehicle.price_30d || selectedVehicle.daily_price * 25;
      const months = Math.max(1, Math.ceil(durationDays / 30));
      return monthlyRate * months;
    }

    if (packageType === "mingguan") {
      const dailyRate =
        serviceType === "Driver"
          ? selectedVehicle.driver_price_24h || selectedVehicle.daily_price
          : selectedVehicle.daily_price;
      return dailyRate * Math.max(7, durationDays);
    }

    // Paket Harian (24 Jam)
    const dailyRate =
      serviceType === "Driver"
        ? selectedVehicle.driver_price_24h || selectedVehicle.daily_price
        : selectedVehicle.daily_price;
    return dailyRate * durationDays;
  }, [selectedVehicle, serviceType, packageType, airportRoute, durationDays]);

  const finalPrice = manualPrice !== null ? manualPrice : autoPrice;
  const remainingAmount = Math.max(0, finalPrice - paidAmount);

  const isLkNewCustomerValid =
    serviceType !== "LK" ||
    customerMode === "existing" ||
    (customerName.trim() !== "" &&
      customerPhone.trim() !== "" &&
      (customerCategory !== "CTN" || Boolean(ktpPhoto && kkPhoto && simPhoto && housePhoto)));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!selectedVehicleId) {
      setErrorMsg("Silakan pilih unit armada terlebih dahulu.");
      return;
    }

    if (customerMode === "existing" && !selectedCustomerId) {
      setErrorMsg("Silakan pilih pelanggan dari database.");
      return;
    }

    if (!isLkNewCustomerValid) {
      setErrorMsg(
        "Untuk Karhun Lepas Kunci (Pelanggan Baru), wajib mengunggah Foto KTP, Foto KK, Foto SIM A, dan Foto Rumah."
      );
      return;
    }

    setIsSubmitting(true);
    const payload = {
      vehicle_id: selectedVehicleId,
      service_type: serviceType,
      customer_category: customerCategory,
      package_type: packageType,
      airport_route: serviceType === "Bandara" ? airportRoute : null,
      start_at: `${startDate} ${startTime}:00`,
      end_at: `${endDate} ${endTime}:00`,
      price: finalPrice,
      paid_amount: paidAmount,
      notes,
      ...(customerMode === "existing"
        ? { customer_id: selectedCustomerId }
        : {
            customer_name: customerName,
            customer_phone: customerPhone,
            customer_ktp_photo: ktpPhoto,
            customer_kk_photo: kkPhoto,
            customer_sim_photo: simPhoto,
            customer_house_photo: housePhoto,
            customer_employee_id_photo: employeeIdPhoto,
            customer_utility_bill_photo: utilityBillPhoto,
            customer_house_ownership_photo: houseOwnershipPhoto,
          }),
    };

    try {
      await api.post("/admin/bookings", payload);

      qc.invalidateQueries({ queryKey: ["admin", "bookings"] });
      qc.invalidateQueries({ queryKey: ["admin", "dashboard"] });

      const targetName = customerMode === "existing" ? selectedCustomerObj?.name || "Pelanggan" : customerName;
      const targetPhone = customerMode === "existing" ? selectedCustomerObj?.phone || "" : customerPhone;
      const layananLabel = serviceType === "LK" ? "Lepas Kunci" : serviceType;
      const statusBayar = remainingAmount === 0 && finalPrice > 0 ? "Lunas" : "Belum Lunas";

      const waTemplate = [
        `Halo Kak ${targetName},`,
        `Booking sewa kendaraan Anda di Caruhun Trans (${officialWa}) telah tercatat:`,
        ``,
        `• Unit / Nopol: ${selectedVehicle?.plate_number || "-"} (${selectedVehicle?.name || ""})`,
        `• Layanan: ${layananLabel}`,
        `• Jadwal: ${startDate} (${startTime} WIB) s.d. ${endDate} (${endTime} WIB)`,
        `• Durasi: ${durationDays} Hari`,
        `• Total Biaya: ${formatRupiah(finalPrice)} (${statusBayar})`,
        remainingAmount > 0 ? `• Sisa Pembayaran: ${formatRupiah(remainingAmount)}` : ``,
        ``,
        `Terima kasih Kak!`,
      ]
        .filter(Boolean)
        .join("\n");

      setCreatedSummary({
        phone: targetPhone,
        message: waTemplate,
      });
    } catch (err: any) {
      if (isNetworkOfflineError(err)) {
        await enqueueOfflineRequest({
          type: "booking",
          title: `Booking ${selectedVehicle?.plate_number || "Unit"}`,
          endpoint: "/admin/bookings",
          method: "POST",
          payload,
        });
        const targetPhone = customerMode === "existing" ? selectedCustomerObj?.phone || "" : customerPhone;
        setCreatedSummary({
          phone: targetPhone,
          message:
            "[Mode Offline] Data booking telah disimpan di HP Anda dan akan otomatis terkirim ke server saat sinyal kembali.",
        });
      } else {
        setErrorMsg(err?.response?.data?.message || "Gagal menyimpan booking baru.");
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

  return (
    <div className="w-full font-body-md text-slate-800 antialiased bg-slate-50/50 min-h-screen p-6 lg:p-8">
      <div className="max-w-4xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between bg-white p-6 rounded-2xl border border-slate-200/80 shadow-2xs">
          <div>
            <div className="flex items-center gap-2 text-xs text-slate-400 mb-1 font-medium">
              <Link href="/admin/bookings" className="hover:text-amber-600">
                Kalender Booking
              </Link>
              <span>&rsaquo;</span>
              <span className="text-slate-800 font-bold">Booking Baru</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900">Form Input Booking Baru</h1>
          </div>

          <Link
            href="/admin/bookings"
            className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold">
            Kembali ke Kalender
          </Link>
        </div>

        {/* Jika Booking Berhasil Disimpan -> Tampilkan Konfirmasi + WhatsApp Gateway */}
        {createdSummary ? (
          <div className="bg-white rounded-2xl border border-emerald-200 p-6 shadow-sm space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
                <span className="material-symbols-outlined">check_circle</span>
              </div>
              <div>
                <h2 className="text-base font-extrabold text-slate-900">Booking Berhasil Disimpan!</h2>
                <p className="text-xs text-slate-500">
                  Anda dapat langsung mengedit dan mengirim konfirmasi WhatsApp ke penyewa.
                </p>
              </div>
            </div>

            <div className="space-y-2 text-xs">
              <label className="block font-bold text-slate-700">Template Pesan WhatsApp (Dapat Diedit Manual)</label>
              <textarea
                rows={9}
                value={createdSummary.message}
                onChange={(e) => setCreatedSummary({ ...createdSummary, message: e.target.value })}
                className="w-full p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs font-medium text-slate-800 focus:bg-white focus:outline-none focus:border-amber-600"
              />
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => router.push("/admin/bookings")}
                className="px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer">
                Lihat di Kalender
              </button>
              <a
                href={`https://wa.me/${normalizeWaPhone(createdSummary.phone)}?text=${encodeURIComponent(
                  createdSummary.message
                )}`}
                target="_blank"
                rel="noopener noreferrer"
                className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold flex items-center gap-1.5">
                <span className="material-symbols-outlined text-[16px]">send</span>
                <span>Kirim WhatsApp ke Penyewa</span>
              </a>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-6">
            {errorMsg && (
              <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold flex items-center gap-2">
                <span className="material-symbols-outlined text-[18px]">error</span>
                <span>{errorMsg}</span>
              </div>
            )}

            {/* Langkah 1: Kategori Penyewa & Jenis Layanan */}
            <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-2xs space-y-4">
              <h2 className="text-sm font-extrabold text-slate-900">1. Kategori Penyewa & Jenis Layanan</h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-2">Kategori Penyewa (Warna Kalender)</label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setCustomerCategory("CTN")}
                      className={`py-2.5 px-3 rounded-xl border text-xs font-extrabold cursor-pointer transition-all ${
                        customerCategory === "CTN"
                          ? "bg-amber-300 text-slate-900 border-amber-500 ring-2 ring-amber-400/50"
                          : "bg-slate-50 text-slate-600 border-slate-200"
                      }`}>
                      Karhun (CTN)
                    </button>
                    <button
                      type="button"
                      onClick={() => setCustomerCategory("RTR")}
                      className={`py-2.5 px-3 rounded-xl border text-xs font-extrabold cursor-pointer transition-all ${
                        customerCategory === "RTR"
                          ? "bg-emerald-800 text-white border-emerald-950 ring-2 ring-emerald-700/40"
                          : "bg-slate-50 text-slate-600 border-slate-200"
                      }`}>
                      Rent to Rent (RTR)
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-2">Pilihan Layanan</label>
                  <div className="grid grid-cols-3 gap-2">
                    {[
                      { id: "LK", label: "Lepas Kunci" },
                      { id: "Driver", label: "Dengan Driver" },
                      { id: "Bandara", label: "Drop Bandara" },
                    ].map((svc) => (
                      <button
                        key={svc.id}
                        type="button"
                        onClick={() => setServiceType(svc.id as ServiceType)}
                        className={`py-2.5 px-2 rounded-xl border text-xs font-bold cursor-pointer transition-all ${
                          serviceType === svc.id
                            ? "bg-slate-900 text-white border-slate-900"
                            : "bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100"
                        }`}>
                        {svc.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Langkah 2: Alur Pelanggan (Lepas Kunci: Baru wajib dokumen vs Lama; Driver/Bandara: langsung) */}
            <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-2xs space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm font-extrabold text-slate-900">2. Data Pelanggan</h2>
                  <p className="text-xs text-slate-500">
                    {serviceType === "LK"
                      ? "Lepas Kunci: Pelanggan Baru wajib melengkapi dokumen KTP, SIM, dan KK sebelum memilih unit."
                      : "Layanan Driver / Bandara: Langsung isi kontak penyewa tanpa formulir dokumen survei."}
                  </p>
                </div>

                <div className="flex items-center bg-slate-100 p-1 rounded-xl text-xs font-bold shrink-0">
                  <button
                    type="button"
                    onClick={() => setCustomerMode("new")}
                    className={`px-3 py-1.5 rounded-lg cursor-pointer ${
                      customerMode === "new" ? "bg-white text-slate-900 shadow-2xs" : "text-slate-500"
                    }`}>
                    Pelanggan Baru
                  </button>
                  <button
                    type="button"
                    onClick={() => setCustomerMode("existing")}
                    className={`px-3 py-1.5 rounded-lg cursor-pointer ${
                      customerMode === "existing" ? "bg-white text-slate-900 shadow-2xs" : "text-slate-500"
                    }`}>
                    Pelanggan Lama
                  </button>
                </div>
              </div>

              {customerMode === "existing" ? (
                <div className="space-y-3">
                  <select
                    required
                    value={selectedCustomerId}
                    onChange={(e) => setSelectedCustomerId(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold text-slate-800">
                    <option value="">-- Pilih Pelanggan dari Database --</option>
                    {customers.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.phone}) {c.id_number ? `• KTP: ${c.id_number}` : ""}
                      </option>
                    ))}
                  </select>
                  {selectedCustomerObj && (
                    <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex flex-wrap gap-4">
                      <span>Nama: <strong>{selectedCustomerObj.name}</strong></span>
                      <span>HP: <strong>{selectedCustomerObj.phone}</strong></span>
                      {selectedCustomerObj.id_number && <span>KTP: <strong>{selectedCustomerObj.id_number}</strong></span>}
                      {selectedCustomerObj.license_number && <span>SIM: <strong>{selectedCustomerObj.license_number}</strong></span>}
                    </div>
                  )}
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Nama Lengkap *</label>
                    <input
                      type="text"
                      required
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      placeholder="Nama lengkap penyewa"
                      className="w-full h-10 px-3 rounded-xl bg-slate-50 border border-slate-200 font-semibold"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Nomor WhatsApp / HP *</label>
                    <input
                      type="tel"
                      required
                      value={customerPhone}
                      onChange={(e) => setCustomerPhone(e.target.value)}
                      placeholder="0812xxxxxxxx"
                      className="w-full h-10 px-3 rounded-xl bg-slate-50 border border-slate-200 font-mono font-semibold"
                    />
                  </div>

                  {serviceType === "LK" && (
                    <div className="sm:col-span-2 space-y-4 pt-2 border-t border-slate-100">
                      <div>
                        <p className="font-extrabold text-slate-800 mb-2">
                          Dokumen Survei Wajib (Foto Langsung) {customerCategory === "CTN" ? "*" : "(Opsional untuk RTR)"}
                        </p>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                          {[
                            { label: "Foto KTP *", val: ktpPhoto, set: setKtpPhoto },
                            { label: "Foto KK *", val: kkPhoto, set: setKkPhoto },
                            { label: "Foto SIM A *", val: simPhoto, set: setSimPhoto },
                            { label: "Foto Rumah *", val: housePhoto, set: setHousePhoto },
                          ].map((doc) => (
                            <label
                              key={doc.label}
                              className={`p-3 rounded-xl border-2 border-dashed cursor-pointer flex flex-col items-center justify-center text-center gap-1.5 min-h-[104px] transition-colors ${
                                doc.val
                                  ? "border-emerald-400 bg-emerald-50/40"
                                  : "border-amber-300 bg-amber-50/40 hover:bg-amber-50"
                              }`}>
                              {doc.val ? (
                                <img src={doc.val} alt={doc.label} className="w-full h-16 object-cover rounded-lg" />
                              ) : (
                                <span className="material-symbols-outlined text-2xl text-amber-600">add_a_photo</span>
                              )}
                              <span className="text-[11px] font-bold text-slate-800">{doc.label}</span>
                              <input
                                type="file"
                                accept="image/*"
                                className="hidden"
                                onChange={async (e) => {
                                  const f = e.target.files?.[0];
                                  if (f) doc.set(await fileToBase64(f));
                                }}
                              />
                            </label>
                          ))}
                        </div>
                      </div>

                      <div>
                        <p className="font-bold text-slate-600 mb-2">Dokumen Pendukung (Jika Ada / Opsional)</p>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                          {[
                            { label: "Kartu ID Pegawai", val: employeeIdPhoto, set: setEmployeeIdPhoto },
                            { label: "Bukti Listrik / PDAM Terakhir", val: utilityBillPhoto, set: setUtilityBillPhoto },
                            { label: "Surat Kepemilikan Rumah", val: houseOwnershipPhoto, set: setHouseOwnershipPhoto },
                          ].map((doc) => (
                            <label
                              key={doc.label}
                              className={`p-3 rounded-xl border border-dashed cursor-pointer flex flex-col items-center justify-center text-center gap-1.5 min-h-[92px] transition-colors ${
                                doc.val
                                  ? "border-emerald-400 bg-emerald-50/40"
                                  : "border-slate-300 bg-slate-50 hover:bg-slate-100"
                              }`}>
                              {doc.val ? (
                                <img src={doc.val} alt={doc.label} className="w-full h-14 object-cover rounded-lg" />
                              ) : (
                                <span className="material-symbols-outlined text-xl text-slate-500">upload_file</span>
                              )}
                              <span className="text-[11px] font-semibold text-slate-700">{doc.label}</span>
                              <input
                                type="file"
                                accept="image/*"
                                className="hidden"
                                onChange={async (e) => {
                                  const f = e.target.files?.[0];
                                  if (f) doc.set(await fileToBase64(f));
                                }}
                              />
                            </label>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Langkah 3: Pemilihan Unit, Paket Tarif, Tanggal Inklusif & Biaya Otomatis */}
            <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-2xs space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-extrabold text-slate-900">3. Unit, Jadwal Inklusif & Hitungan Tarif</h2>
                <span className="px-3 py-1 rounded-full bg-amber-100 text-amber-800 text-xs font-extrabold">
                  Durasi: {durationDays} Hari (Minimal 1 Hari)
                </span>
              </div>

              {!isLkNewCustomerValid && (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs font-semibold">
                  Lengkapi Nomor KTP, SIM, dan KK pada bagian Data Pelanggan sebelum menyelesaikan booking Lepas Kunci.
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Pilih Unit Armada</label>
                  <select
                    required
                    value={selectedVehicleId}
                    onChange={(e) => {
                      setSelectedVehicleId(e.target.value);
                      setManualPrice(null);
                    }}
                    className="w-full h-10 px-3 rounded-xl bg-slate-50 border border-slate-200 font-bold text-slate-800">
                    {vehicles.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.plate_number} — {v.name} ({formatRupiah(v.daily_price)}/hari)
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Paket Tarif</label>
                  {serviceType === "Bandara" ? (
                    <select
                      value={airportRoute}
                      onChange={(e) => {
                        setAirportRoute(e.target.value as AirportRoute);
                        setManualPrice(null);
                      }}
                      className="w-full h-10 px-3 rounded-xl bg-slate-50 border border-slate-200 font-bold text-slate-800">
                      <option value="cgk">Drop-off Bandara Soekarno-Hatta (CGK)</option>
                      <option value="hlp">Drop-off Bandara Halim (HLP)</option>
                      <option value="whoosh">Drop-off Stasiun Whoosh Halim / Karawang</option>
                    </select>
                  ) : (
                    <select
                      value={packageType}
                      onChange={(e) => {
                        setPackageType(e.target.value as PackageType);
                        setManualPrice(null);
                      }}
                      className="w-full h-10 px-3 rounded-xl bg-slate-50 border border-slate-200 font-bold text-slate-800">
                      <option value="12_jam">Paket 12 Jam</option>
                      <option value="harian">Paket Harian (24 Jam)</option>
                      <option value="mingguan">Paket Mingguan (Min. 7 Hari)</option>
                      <option value="bulanan">Paket Bulanan (30 Hari)</option>
                    </select>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Tanggal Mulai</label>
                  <input
                    type="date"
                    required
                    value={startDate}
                    onChange={(e) => {
                      setStartDate(e.target.value);
                      if (e.target.value > endDate) setEndDate(e.target.value);
                    }}
                    className="w-full h-10 px-3 rounded-xl bg-slate-50 border border-slate-200 font-semibold"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Jam Mulai (Fleksibel)</label>
                  <input
                    type="time"
                    required
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl bg-slate-50 border border-slate-200 font-semibold"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Tanggal Selesai</label>
                  <input
                    type="date"
                    required
                    min={startDate}
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl bg-slate-50 border border-slate-200 font-semibold"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Jam Selesai (Fleksibel)</label>
                  <input
                    type="time"
                    required
                    value={endTime}
                    onChange={(e) => setEndTime(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl bg-slate-50 border border-slate-200 font-semibold"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-4 rounded-2xl bg-slate-50 border border-slate-200 text-xs">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Total Biaya Otomatis</label>
                  <div className="relative flex items-center">
                    <span className="absolute left-3 font-bold text-slate-400 select-none">Rp</span>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={finalPrice.toLocaleString("id-ID")}
                      onChange={(e) => {
                        const raw = e.target.value.replace(/\D/g, "");
                        setManualPrice(raw === "" ? 0 : Number(raw));
                      }}
                      className="w-full h-10 pl-9 pr-3 rounded-xl bg-white border border-slate-200 font-mono font-extrabold text-slate-900 focus:outline-none focus:border-amber-600"
                    />
                  </div>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Dibayar / DP</label>
                  <div className="relative flex items-center">
                    <span className="absolute left-3 font-bold text-slate-400 select-none">Rp</span>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={paidAmount.toLocaleString("id-ID")}
                      onChange={(e) => {
                        const raw = e.target.value.replace(/\D/g, "");
                        setPaidAmount(raw === "" ? 0 : Number(raw));
                      }}
                      className="w-full h-10 pl-9 pr-3 rounded-xl bg-white border border-slate-200 font-mono font-bold text-emerald-700 focus:outline-none focus:border-amber-600"
                    />
                  </div>
                </div>
                <div className="flex flex-col justify-center">
                  <span className="font-bold text-slate-500">Sisa Tagihan</span>
                  <span className={`text-base font-extrabold ${remainingAmount > 0 ? "text-rose-600" : "text-emerald-700"}`}>
                    {formatRupiah(remainingAmount)} ({remainingAmount === 0 && finalPrice > 0 ? "Lunas" : "Belum Lunas"})
                  </span>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Catatan Tambahan</label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Lokasi jemput, rute bandara, atau catatan khusus..."
                  className="w-full h-10 px-3 rounded-xl bg-slate-50 border border-slate-200 text-xs font-medium"
                />
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <Link
                  href="/admin/bookings"
                  className="px-5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold">
                  Batal
                </Link>
                <button
                  type="submit"
                  disabled={isSubmitting || !isLkNewCustomerValid}
                  className="px-6 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-extrabold shadow-sm cursor-pointer disabled:opacity-50">
                  {isSubmitting ? "Menyimpan Booking..." : "Simpan Booking"}
                </button>
              </div>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
