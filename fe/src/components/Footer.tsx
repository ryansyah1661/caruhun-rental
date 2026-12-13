"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";

export default function Footer() {
  const pathname = usePathname();

  if (pathname?.startsWith("/admin") || pathname?.startsWith("/login")) {
    return null;
  }

  return (
    <footer className="bg-slate-900 text-slate-300 border-t border-slate-800 font-body-md">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-14 pb-10">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-10 pb-12 border-b border-slate-800">
          {/* Kolom 1: Identitas Brand (5 cols) */}
          <div className="lg:col-span-5 space-y-4">
            <Link href="/" className="inline-flex items-center gap-3.5 group">
              <div className="w-12 h-12 flex items-center justify-center shrink-0">
                <img
                  src="/images/logo.png"
                  alt="Logo Caruhun"
                  className="w-full h-full object-contain transition-transform duration-300 group-hover:scale-105"
                />
              </div>
              <div className="flex flex-col leading-tight">
                <span className="font-extrabold text-lg text-white tracking-tight">CARUHUN TRANS</span>
                <span className="text-[10px] font-bold text-amber-500 uppercase tracking-widest mt-0.5">
                  Rental Armada
                </span>
              </div>
            </Link>

            <p className="text-xs sm:text-sm text-slate-400 leading-relaxed max-w-sm">
              Penyedia layanan sewa kendaraan MPV, SUV, City Car, hingga Minibus dengan perawatan berkala dan sistem
              penjadwalan transparan untuk perjalanan pribadi maupun dinas.
            </p>

            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-slate-800/80 border border-slate-700/80 text-xs font-medium text-slate-200">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              <span>Layanan Reservasi & Bantuan Darurat 24/7</span>
            </div>
          </div>

          {/* Kolom 2: Navigasi Halaman (2 cols) */}
          <div className="lg:col-span-2 space-y-3.5">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-white">Navigasi</h3>
            <ul className="space-y-2.5 text-xs font-medium text-slate-400">
              <li>
                <Link href="/" className="hover:text-amber-400 transition-colors">
                  Beranda
                </Link>
              </li>
              <li>
                <Link href="/tentang" className="hover:text-amber-400 transition-colors">
                  Tentang Kami
                </Link>
              </li>
              <li>
                <Link href="/cari" className="hover:text-amber-400 transition-colors">
                  Cek Ketersediaan
                </Link>
              </li>
              <li>
                <Link href="/tarif" className="hover:text-amber-400 transition-colors">
                  Tarif & Cek Ongkir
                </Link>
              </li>
              <li>
                <Link href="/keunggulan" className="hover:text-amber-400 transition-colors">
                  Keunggulan & Cara Sewa
                </Link>
              </li>
              <li>
                <Link href="/partner" className="hover:text-amber-400 transition-colors">
                  Partner & Kemitraan
                </Link>
              </li>
            </ul>
          </div>

          {/* Kolom 3: Paket Layanan (2 cols) */}
          <div className="lg:col-span-2 space-y-3.5">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-white">Layanan</h3>
            <ul className="space-y-2.5 text-xs font-medium text-slate-400">
              <li>
                <Link href="/cari?paket=lepas-kunci" className="hover:text-amber-400 transition-colors">
                  Sewa Lepas Kunci
                </Link>
              </li>
              <li>
                <Link href="/cari?paket=dengan-driver" className="hover:text-amber-400 transition-colors">
                  Sewa Dengan Driver
                </Link>
              </li>
              <li>
                <Link href="/cari?paket=bandara" className="hover:text-amber-400 transition-colors">
                  Drop-off Bandara
                </Link>
              </li>
              <li>
                <Link href="/partner" className="hover:text-amber-400 transition-colors">
                  Kontrak Korporat
                </Link>
              </li>
            </ul>
          </div>

          {/* Kolom 4: Kontak & Operasional (3 cols) */}
          <div className="lg:col-span-3 space-y-3.5">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-white">Kontak</h3>
            <ul className="space-y-3 text-xs text-slate-400">
              <li className="flex items-center gap-2">
                <span className="material-symbols-outlined text-[16px] text-amber-500 shrink-0">schedule</span>
                <span>Operasional Pool: 24 Jam</span>
              </li>
              <li className="flex items-center gap-2">
                <span className="material-symbols-outlined text-[16px] text-amber-500 shrink-0">call</span>
                <a
                  href="tel:+62 851-8851-8018"
                  className="hover:text-amber-400 transition-colors font-medium text-slate-300">
                  +62 851-8851-8018
                </a>
              </li>
              <li className="flex items-center gap-2">
                <span className="material-symbols-outlined text-[16px] text-amber-500 shrink-0">mail</span>
                <a href="mailto:caruhuninfo@gmail.com" className="hover:text-amber-400 transition-colors">
                  caruhuninfo@gmail.com
                </a>
              </li>
              <li className="flex items-center gap-2">
                <span className="material-symbols-outlined text-[16px] text-amber-500 shrink-0">photo_camera</span>
                <a
                  href="https://instagram.com/caruhun_transport"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-amber-400 transition-colors">
                  Instagram: @caruhun_transport
                </a>
              </li>
              <li className="flex items-center gap-2">
                <span className="material-symbols-outlined text-[16px] text-amber-500 shrink-0">music_note</span>
                <a
                  href="https://tiktok.com/@caruhun.transport"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-amber-400 transition-colors">
                  TikTok: @caruhun.transport
                </a>
              </li>
            </ul>
          </div>
        </div>

        {/* Bottom Copyright Bar */}
        <div className="pt-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-[11px] text-slate-500">
          <p>&copy; {new Date().getFullYear()} PT Caruhun Trans. All rights reserved.</p>
          <div className="flex items-center gap-4">
            <Link href="/keunggulan#cara-sewa" className="hover:text-slate-300 transition-colors">
              Syarat & Ketentuan Sewa
            </Link>
            <span>•</span>
            <Link href="/partner" className="hover:text-slate-300 transition-colors">
              Program Mitra
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
