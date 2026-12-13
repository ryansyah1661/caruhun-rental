"use client";

import React, { useState, useMemo, useEffect, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { useBookings, useBookingFormOptions } from "@/lib/use-bookings";

interface LineItem {
  id: string;
  item: string;
  description: string;
  qty: number;
  unitPrice: number;
}

function formatRupiah(val: number): string {
  return "Rp " + Number(val || 0).toLocaleString("id-ID");
}

function InvoiceBuilderContent() {
  const searchParams = useSearchParams();
  const initialBookingId = searchParams.get("bookingId") || "";

  const { data: bookingRes } = useBookings();
  const { data: formOptions } = useBookingFormOptions();
  const bookings = useMemo(() => bookingRes?.bookings || [], [bookingRes?.bookings]);
  const customers = useMemo(() => formOptions?.customers || [], [formOptions?.customers]);

  const [docType, setDocType] = useState<"invoice" | "nota">("invoice");
  const [selectedBookingId, setSelectedBookingId] = useState<string>(initialBookingId);
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>("");

  const todayFormatted = useMemo(
    () =>
      new Intl.DateTimeFormat("id-ID", {
        day: "numeric",
        month: "long",
        year: "numeric",
      }).format(new Date()),
    []
  );

  const [docNumber, setDocNumber] = useState<string>(() => {
    const d = new Date();
    const ym = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}`;
    return `INV/CRH/${ym}/${String(d.getDate()).padStart(2, "0")}01`;
  });
  const [docDate, setDocDate] = useState<string>(todayFormatted);

  // Info Pelanggan & Unit
  const [customerName, setCustomerName] = useState<string>("Pelanggan Caruhun");
  const [customerPhone, setCustomerPhone] = useState<string>("-");
  const [vehicleInfo, setVehicleInfo] = useState<string>("-");
  const [rentalPeriod, setRentalPeriod] = useState<string>("-");
  const [serviceLabel, setServiceLabel] = useState<string>("Lepas Kunci");

  // Rincian Item & Pembayaran (Manual)
  const [items, setItems] = useState<LineItem[]>([
    { id: "1", item: "Sewa Mobil", description: "Unit armada harian", qty: 1, unitPrice: 350000 },
  ]);
  const [discount, setDiscount] = useState<number>(0);
  const [paidAmount, setPaidAmount] = useState<number>(0);

  // Info Rekening & Catatan (tersimpan otomatis)
  const [bankInfo, setBankInfo] = useState<string>("BCA 123-456-7890 a.n. Caruhun Trans");
  const [notes, setNotes] = useState<string>(
    "Terima kasih telah menggunakan layanan Caruhun Trans. Harap simpan dokumen ini sebagai bukti transaksi resmi."
  );

  useEffect(() => {
    if (typeof window !== "undefined") {
      const savedBank = localStorage.getItem("caruhun_invoice_bank");
      if (savedBank) setBankInfo(savedBank);
    }
  }, []);

  useEffect(() => {
    if (initialBookingId && !selectedBookingId) {
      setSelectedBookingId(initialBookingId);
    }
  }, [initialBookingId, selectedBookingId]);

  useEffect(() => {
    if (!selectedBookingId || bookings.length === 0) return;
    const found = bookings.find((b) => b.id === selectedBookingId);
    if (!found) return;

    setCustomerName(found.renterName || "Pelanggan Caruhun");
    setCustomerPhone(found.renterPhone || "-");
    setVehicleInfo(`${found.shortNopol} — ${found.unitName}`);
    setRentalPeriod(`${found.startDateFull} s.d. ${found.endDateFull}`);
    setServiceLabel(found.serviceType === "LK" ? "Lepas Kunci" : found.serviceType);
    setItems([
      {
        id: "main",
        item: `Sewa ${found.unitName} (${found.shortNopol})`,
        description: `${found.serviceType === "LK" ? "Lepas Kunci" : found.serviceType} • ${found.duration}`,
        qty: 1,
        unitPrice: found.totalAmount || 0,
      },
    ]);
    setPaidAmount(found.depositAmount || 0);
  }, [selectedBookingId, bookings]);

  const handleSwitchDocType = (type: "invoice" | "nota") => {
    setDocType(type);
    setDocNumber((prev) =>
      type === "nota" ? prev.replace(/^INV\//, "NOTA/") : prev.replace(/^NOTA\//, "INV/")
    );
  };

  const subtotal = useMemo(
    () => items.reduce((sum, item) => sum + Number(item.qty || 0) * Number(item.unitPrice || 0), 0),
    [items]
  );
  const grandTotal = Math.max(0, subtotal - discount);
  const remainingAmount = Math.max(0, grandTotal - paidAmount);
  const isPaid = grandTotal > 0 && remainingAmount === 0;

  const handleAddItem = () => {
    setItems((prev) => [
      ...prev,
      { id: String(Date.now()), item: "", description: "", qty: 1, unitPrice: 0 },
    ]);
  };

  const handleUpdateItem = (id: string, field: keyof LineItem, value: string | number) => {
    setItems((prev) => prev.map((it) => (it.id === id ? { ...it, [field]: value } : it)));
  };

  const handleRemoveItem = (id: string) => {
    setItems((prev) => (prev.length > 1 ? prev.filter((it) => it.id !== id) : prev));
  };

  return (
    <div className="w-full font-body-md text-slate-800 antialiased bg-slate-100/70 min-h-screen p-4 sm:p-6 lg:p-8 print:bg-white print:p-0">
      <div className="max-w-7xl mx-auto space-y-6">
        {/* Header Bar (Disembunyikan saat cetak) */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-4 print:hidden">
          <div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900">Generator Invoice & Nota</h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Pilih data booking atau isi manual, lalu cetak atau simpan PDF.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex bg-slate-100 p-1 rounded-xl text-xs font-bold">
              <button
                type="button"
                onClick={() => handleSwitchDocType("invoice")}
                className={`px-3.5 py-1.5 rounded-lg cursor-pointer ${
                  docType === "invoice" ? "bg-amber-600 text-white shadow-2xs" : "text-slate-600"
                }`}>
                Invoice (A4)
              </button>
              <button
                type="button"
                onClick={() => handleSwitchDocType("nota")}
                className={`px-3.5 py-1.5 rounded-lg cursor-pointer ${
                  docType === "nota" ? "bg-slate-900 text-white shadow-2xs" : "text-slate-600"
                }`}>
                Nota Pembayaran
              </button>
            </div>
            <button
              type="button"
              onClick={() => window.print()}
              className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold flex items-center gap-1.5 shadow-sm cursor-pointer">
              <span className="material-symbols-outlined text-[18px]">print</span>
              <span>Cetak / Simpan PDF</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* Panel Editor Kiri (Disembunyikan saat cetak) */}
          <div className="xl:col-span-5 bg-white rounded-2xl border border-slate-200/80 p-5 shadow-2xs space-y-4 text-xs print:hidden">
            <div className="space-y-1.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Pilih Pelanggan</label>
                  <select
                    value={selectedCustomerId}
                    onChange={(e) => {
                      const cid = e.target.value;
                      setSelectedCustomerId(cid);
                      const c = customers.find((x) => x.id === cid);
                      if (c) {
                        setCustomerName(c.name);
                        setCustomerPhone(c.phone || "-");
                      }
                    }}
                    className="w-full h-9 px-3 rounded-xl bg-slate-50 border border-slate-200 font-bold text-slate-800">
                    <option value="">-- Pilih Pelanggan --</option>
                    {customers.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.phone})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Pilih Jadwal Booking</label>
                  <select
                    value={selectedBookingId}
                    onChange={(e) => setSelectedBookingId(e.target.value)}
                    className="w-full h-9 px-3 rounded-xl bg-slate-50 border border-slate-200 font-bold text-slate-800">
                    <option value="">-- Pilih Booking --</option>
                    {bookings.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.shortNopol} • {b.renterName} ({b.startDate})
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <p className="text-[11px] text-slate-400">Atau isi manual di bawah.</p>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Nomor Dokumen</label>
                <input
                  type="text"
                  value={docNumber}
                  onChange={(e) => setDocNumber(e.target.value)}
                  className="w-full h-9 px-3 rounded-xl bg-slate-50 border border-slate-200 font-mono font-bold"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Tanggal</label>
                <input
                  type="text"
                  value={docDate}
                  onChange={(e) => setDocDate(e.target.value)}
                  className="w-full h-9 px-3 rounded-xl bg-slate-50 border border-slate-200 font-semibold"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Nama Penyewa</label>
                <input
                  type="text"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  className="w-full h-9 px-3 rounded-xl bg-slate-50 border border-slate-200 font-semibold"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">No. HP / WhatsApp</label>
                <input
                  type="text"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  className="w-full h-9 px-3 rounded-xl bg-slate-50 border border-slate-200 font-mono font-semibold"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Unit & Plat Nomor</label>
                <input
                  type="text"
                  value={vehicleInfo}
                  onChange={(e) => setVehicleInfo(e.target.value)}
                  className="w-full h-9 px-3 rounded-xl bg-slate-50 border border-slate-200 font-semibold"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Layanan</label>
                <input
                  type="text"
                  value={serviceLabel}
                  onChange={(e) => setServiceLabel(e.target.value)}
                  className="w-full h-9 px-3 rounded-xl bg-slate-50 border border-slate-200 font-semibold"
                />
              </div>
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">Periode Sewa</label>
              <input
                type="text"
                value={rentalPeriod}
                onChange={(e) => setRentalPeriod(e.target.value)}
                className="w-full h-9 px-3 rounded-xl bg-slate-50 border border-slate-200 font-semibold"
              />
            </div>

            {/* Rincian Item */}
            <div className="space-y-2 pt-2 border-t border-slate-100">
              <div className="flex items-center justify-between">
                <span className="font-extrabold text-slate-800">Rincian Biaya</span>
                <button
                  type="button"
                  onClick={handleAddItem}
                  className="px-2.5 py-1 rounded-lg bg-amber-100 hover:bg-amber-200 text-amber-900 font-bold text-[11px] cursor-pointer">
                  + Tambah Baris
                </button>
              </div>
              {items.map((it) => (
                <div key={it.id} className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
                  <div className="grid grid-cols-12 gap-1.5 items-center">
                    <input
                      type="text"
                      value={it.item}
                      onChange={(e) => handleUpdateItem(it.id, "item", e.target.value)}
                      placeholder="Nama Item (misal: Sewa Avanza)"
                      className="col-span-6 h-8 px-2.5 rounded-lg bg-white border border-slate-200 text-[11px] font-bold"
                    />
                    <input
                      type="number"
                      min={1}
                      value={it.qty}
                      onChange={(e) => handleUpdateItem(it.id, "qty", Math.max(1, Number(e.target.value) || 1))}
                      placeholder="Qty"
                      className="col-span-2 h-8 px-2 rounded-lg bg-white border border-slate-200 text-[11px] font-bold text-center"
                    />
                    <input
                      type="text"
                      inputMode="numeric"
                      value={it.unitPrice.toLocaleString("id-ID")}
                      onChange={(e) => {
                        const raw = e.target.value.replace(/\D/g, "");
                        handleUpdateItem(it.id, "unitPrice", raw === "" ? 0 : Number(raw));
                      }}
                      placeholder="Harga"
                      className="col-span-3 h-8 px-2 rounded-lg bg-white border border-slate-200 font-mono text-[11px] font-bold text-right"
                    />
                    <button
                      type="button"
                      onClick={() => handleRemoveItem(it.id)}
                      className="col-span-1 h-8 rounded-lg text-rose-500 hover:bg-rose-50 flex items-center justify-center cursor-pointer">
                      <span className="material-symbols-outlined text-[16px]">delete</span>
                    </button>
                  </div>
                  <input
                    type="text"
                    value={it.description}
                    onChange={(e) => handleUpdateItem(it.id, "description", e.target.value)}
                    placeholder="Deskripsi item (opsional, misal: Dengan Driver / Drop Bandara)"
                    className="w-full h-8 px-2.5 rounded-lg bg-white border border-slate-200 text-[11px] text-slate-600"
                  />
                </div>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-100">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Diskon</label>
                <div className="relative flex items-center">
                  <span className="absolute left-3 font-bold text-slate-400">Rp</span>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={discount.toLocaleString("id-ID")}
                    onChange={(e) => {
                      const raw = e.target.value.replace(/\D/g, "");
                      setDiscount(raw === "" ? 0 : Number(raw));
                    }}
                    className="w-full h-9 pl-9 pr-3 rounded-xl bg-slate-50 border border-slate-200 font-mono font-bold"
                  />
                </div>
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Sudah Dibayar / DP</label>
                <div className="relative flex items-center">
                  <span className="absolute left-3 font-bold text-slate-400">Rp</span>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={paidAmount.toLocaleString("id-ID")}
                    onChange={(e) => {
                      const raw = e.target.value.replace(/\D/g, "");
                      setPaidAmount(raw === "" ? 0 : Number(raw));
                    }}
                    className="w-full h-9 pl-9 pr-3 rounded-xl bg-slate-50 border border-slate-200 font-mono font-bold text-emerald-700"
                  />
                </div>
              </div>
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">Rekening Pembayaran</label>
              <input
                type="text"
                value={bankInfo}
                onChange={(e) => {
                  setBankInfo(e.target.value);
                  if (typeof window !== "undefined") {
                    localStorage.setItem("caruhun_invoice_bank", e.target.value);
                  }
                }}
                className="w-full h-9 px-3 rounded-xl bg-slate-50 border border-slate-200 font-semibold"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">Catatan Kaki</label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs"
              />
            </div>
          </div>

          {/* Preview Cetak Kanan */}
          <div className="xl:col-span-7 print:col-span-12">
            <div
              className={`bg-white border border-slate-200 shadow-sm mx-auto p-8 space-y-6 print:border-none print:shadow-none ${
                docType === "nota" ? "max-w-xl rounded-2xl" : "w-full rounded-2xl"
              }`}>
              {/* Kop Surat Caruhun Trans */}
              <div className="flex items-start justify-between border-b-2 border-slate-900 pb-5 gap-4">
                <div className="flex items-center gap-3">
                  <img src="/images/logo.png" alt="Caruhun Trans" className="h-12 w-auto object-contain" />
                  <div>
                    <h2 className="text-lg font-black text-slate-900 tracking-tight">CARUHUN TRANS</h2>
                    <p className="text-[11px] text-slate-500">Layanan Sewa Mobil Lepas Kunci, Driver & Bandara</p>
                    <p className="text-[11px] text-slate-500">Jl. Raya Pajajaran No. 45, Bogor &bull; Jabodetabek</p>
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-xl font-black uppercase tracking-wider text-amber-600">
                    {docType === "invoice" ? "INVOICE" : "NOTA SEWA"}
                  </div>
                  <div className="text-xs font-mono font-bold text-slate-800 mt-1">{docNumber}</div>
                  <div className="text-[11px] text-slate-500 mt-0.5">{docDate}</div>
                </div>
              </div>

              {/* Info Kepada & Unit */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs bg-slate-50 p-4 rounded-xl border border-slate-200">
                <div className="space-y-1">
                  <span className="text-[10px] font-bold uppercase text-slate-400">Kepada Yth.</span>
                  <div className="font-extrabold text-sm text-slate-900">{customerName}</div>
                  <div className="font-mono text-slate-600">{customerPhone}</div>
                </div>
                <div className="space-y-1">
                  <span className="text-[10px] font-bold uppercase text-slate-400">Detail Sewa</span>
                  <div className="font-bold text-slate-900">{vehicleInfo}</div>
                  <div className="text-slate-600">
                    {serviceLabel} &bull; {rentalPeriod}
                  </div>
                </div>
              </div>

              {/* Tabel Rincian */}
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-900 text-white">
                    <th className="px-3.5 py-2.5 rounded-tl-lg">Item & Deskripsi</th>
                    <th className="px-3.5 py-2.5 text-center">Qty</th>
                    <th className="px-3.5 py-2.5 text-right">Harga</th>
                    <th className="px-3.5 py-2.5 text-right rounded-tr-lg">Jumlah</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 border-x border-b border-slate-200">
                  {items.map((it) => (
                    <tr key={it.id}>
                      <td className="px-3.5 py-3">
                        <div className="font-bold text-slate-900">{it.item || "-"}</div>
                        {it.description && <div className="text-[11px] text-slate-500 mt-0.5">{it.description}</div>}
                      </td>
                      <td className="px-3.5 py-3 text-center text-slate-700 font-bold">{it.qty}</td>
                      <td className="px-3.5 py-3 text-right font-mono text-slate-600">
                        {formatRupiah(it.unitPrice)}
                      </td>
                      <td className="px-3.5 py-3 text-right font-mono font-bold text-slate-900">
                        {formatRupiah(Number(it.qty || 0) * Number(it.unitPrice || 0))}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              {/* Ringkasan Total & Status Lunas */}
              <div className="flex flex-col sm:flex-row justify-between items-start sm:items-end gap-4 pt-2">
                <div className="space-y-2">
                  <span
                    className={`inline-block px-4 py-1.5 rounded-lg border-2 font-black text-xs uppercase tracking-widest ${
                      isPaid
                        ? "border-emerald-600 text-emerald-700 bg-emerald-50"
                        : "border-rose-600 text-rose-700 bg-rose-50"
                    }`}>
                    {isPaid ? "LUNAS" : "BELUM LUNAS"}
                  </span>
                  {docType === "invoice" && (
                    <div className="text-[11px] text-slate-600">
                      <span className="font-bold text-slate-800 block">Transfer Pembayaran:</span>
                      <span>{bankInfo}</span>
                    </div>
                  )}
                </div>

                <div className="w-full sm:w-64 space-y-1.5 text-xs">
                  <div className="flex justify-between text-slate-600">
                    <span>Subtotal</span>
                    <span className="font-mono font-bold">{formatRupiah(subtotal)}</span>
                  </div>
                  {discount > 0 && (
                    <div className="flex justify-between text-rose-600">
                      <span>Diskon</span>
                      <span className="font-mono font-bold">- {formatRupiah(discount)}</span>
                    </div>
                  )}
                  <div className="flex justify-between text-sm font-extrabold text-slate-900 border-t border-slate-200 pt-1.5">
                    <span>Total Tagihan</span>
                    <span className="font-mono">{formatRupiah(grandTotal)}</span>
                  </div>
                  <div className="flex justify-between text-emerald-700 font-bold">
                    <span>Sudah Dibayar / DP</span>
                    <span className="font-mono">{formatRupiah(paidAmount)}</span>
                  </div>
                  <div className="flex justify-between text-sm font-extrabold text-rose-700 bg-slate-50 px-2.5 py-1.5 rounded-lg border border-slate-200">
                    <span>Sisa Tagihan</span>
                    <span className="font-mono">{formatRupiah(remainingAmount)}</span>
                  </div>
                </div>
              </div>

              {/* Catatan & Tanda Tangan */}
              <div className="pt-4 border-t border-slate-200 space-y-6">
                <p className="text-[11px] text-slate-500 italic">{notes}</p>
                <div className="grid grid-cols-2 gap-8 text-center text-xs pt-2">
                  <div>
                    <p className="text-slate-500 mb-12">Penyewa,</p>
                    <p className="font-bold text-slate-900 border-t border-slate-300 pt-1 inline-block px-6">
                      {customerName}
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-500 mb-12">Hormat Kami, Caruhun Trans</p>
                    <p className="font-bold text-slate-900 border-t border-slate-300 pt-1 inline-block px-6">
                      Admin Operasional
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function InvoicesPage() {
  return (
    <Suspense fallback={<div className="p-8 text-xs text-slate-400">Memuat generator Invoice & Nota...</div>}>
      <InvoiceBuilderContent />
    </Suspense>
  );
}
