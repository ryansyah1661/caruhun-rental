"use client";

import React, { useEffect, useRef, useState } from "react";
import type { GpsVehicleItem } from "@/lib/use-tracking";

declare global {
  interface Window {
    L: any;
  }
}

interface LiveFleetMapProps {
  vehicles: GpsVehicleItem[];
  selectedVehicleId: string | null;
  onSelectVehicle: (vehicle: GpsVehicleItem) => void;
}

// Hitung sudut arah gerak (bearing) dalam derajat (0 = Utara)
function calculateBearing(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const toDeg = (rad: number) => (rad * 180) / Math.PI;
  const dLng = toRad(lng2 - lng1);
  const y = Math.sin(dLng) * Math.cos(toRad(lat2));
  const x =
    Math.cos(toRad(lat1)) * Math.sin(toRad(lat2)) -
    Math.sin(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.cos(dLng);
  const brng = toDeg(Math.atan2(y, x));
  return (brng + 360) % 360;
}

// Buat HTML Ikon Mobil Top-Down ala GoCar
function buildCarMarkerHtml(v: GpsVehicleItem, isSelected: boolean, heading: number): string {
  const isMoving = v.gps_status === "moving";
  const isParked = v.gps_status === "parked";

  const bodyColor = isMoving ? "#10b981" : isParked ? "#f59e0b" : "#64748b";
  const roofColor = isMoving ? "#059669" : isParked ? "#d97706" : "#475569";
  const badgeBg = isMoving ? "#065f46" : isParked ? "#92400e" : "#334155";
  const ringClass = isSelected ? "ring-4 ring-amber-400/80 shadow-xl scale-110" : "";

  const pulseRing = isMoving
    ? `<span style="position:absolute;inset:-6px;border-radius:9999px;background:rgba(16,185,129,0.28);animation:ping 1.8s cubic-bezier(0,0,0.2,1) infinite;"></span>`
    : "";

  const speedText = isMoving ? ` • ${v.last_speed} km/h` : "";

  return `
    <div style="display:flex;flex-direction:column;align-items:center;transform:translate(-50%,-50%);cursor:pointer;user-select:none;">
      <div class="${ringClass}" style="position:relative;width:38px;height:38px;border-radius:9999px;background:rgba(255,255,255,0.92);box-shadow:0 4px 12px rgba(15,23,42,0.25);display:flex;align-items:center;justify-content:center;transition:transform 0.25s ease;">
        ${pulseRing}
        <div style="transform:rotate(${heading}deg);transition:transform 0.6s ease;display:flex;align-items:center;justify-content:center;">
          <!-- Top-down GoCar style SVG -->
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
            <!-- Ban -->
            <rect x="4" y="4" width="2.5" height="4.5" rx="1" fill="#1e293b"/>
            <rect x="17.5" y="4" width="2.5" height="4.5" rx="1" fill="#1e293b"/>
            <rect x="4" y="15.5" width="2.5" height="4.5" rx="1" fill="#1e293b"/>
            <rect x="17.5" y="15.5" width="2.5" height="4.5" rx="1" fill="#1e293b"/>
            <!-- Bodi Mobil -->
            <rect x="6" y="2" width="12" height="20" rx="4.5" fill="${bodyColor}" stroke="#ffffff" stroke-width="1.2"/>
            <!-- Kaca Depan -->
            <path d="M7.8 7.5C7.8 6.4 8.7 5.8 12 5.8C15.3 5.8 16.2 6.4 16.2 7.5L15.6 10H8.4L7.8 7.5Z" fill="#1e293b"/>
            <!-- Atap -->
            <rect x="8.3" y="10" width="7.4" height="5.5" rx="1.5" fill="${roofColor}"/>
            <!-- Kaca Belakang -->
            <path d="M8.5 15.8H15.5L15.8 17.5C15.8 18.2 14.5 18.6 12 18.6C9.5 18.6 8.2 18.2 8.2 17.5L8.5 15.8Z" fill="#334155"/>
            <!-- Lampu Depan -->
            <circle cx="8" cy="3.2" r="0.9" fill="#fef08a"/>
            <circle cx="16" cy="3.2" r="0.9" fill="#fef08a"/>
          </svg>
        </div>
      </div>
      <div style="margin-top:3px;padding:2px 7px;border-radius:9999px;background:${badgeBg};color:#ffffff;font-size:10px;font-weight:800;white-space:nowrap;box-shadow:0 2px 6px rgba(0,0,0,0.28);letter-spacing:0.02em;border:1.5px solid #ffffff;">
        ${v.nopol}${speedText}
      </div>
    </div>
  `;
}

export default function LiveFleetMap({
  vehicles,
  selectedVehicleId,
  onSelectVehicle,
}: LiveFleetMapProps) {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<any>(null);
  const tileLayerRef = useRef<any>(null);
  const markersRef = useRef<
    Map<
      string,
      {
        marker: any;
        lat: number;
        lng: number;
        heading: number;
        animFrame?: number;
      }
    >
  >(new Map());

  const [leafletReady, setLeafletReady] = useState(false);
  const [mapType, setMapType] = useState<"street" | "satellite">("street");

  // 1. Load Leaflet CSS & JS dari CDN sekali saja
  useEffect(() => {
    if (typeof window === "undefined") return;

    if (window.L) {
      setLeafletReady(true);
      return;
    }

    if (!document.getElementById("leaflet-css")) {
      const link = document.createElement("link");
      link.id = "leaflet-css";
      link.rel = "stylesheet";
      link.href = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.css";
      document.head.appendChild(link);
    }

    const existingScript = document.getElementById("leaflet-js") as HTMLScriptElement | null;
    if (existingScript) {
      existingScript.addEventListener("load", () => setLeafletReady(true));
      return;
    }

    const script = document.createElement("script");
    script.id = "leaflet-js";
    script.src = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.js";
    script.async = true;
    script.onload = () => setLeafletReady(true);
    document.body.appendChild(script);
  }, []);

  // 2. Inisialisasi Peta Leaflet
  useEffect(() => {
    if (!leafletReady || !mapContainerRef.current || mapInstanceRef.current) return;

    const L = window.L;
    const map = L.map(mapContainerRef.current, {
      center: [-6.595024, 106.805541],
      zoom: 12,
      zoomControl: false,
    });

    L.control.zoom({ position: "bottomright" }).addTo(map);

    const tileUrl = "https://mt1.google.com/vt/lyrs=m&x={x}&y={y}&z={z}";
    const tileLayer = L.tileLayer(tileUrl, {
      maxZoom: 20,
      attribution: "&copy; Google Maps",
    }).addTo(map);

    mapInstanceRef.current = map;
    tileLayerRef.current = tileLayer;

    return () => {
      map.remove();
      mapInstanceRef.current = null;
      tileLayerRef.current = null;
      markersRef.current.clear();
    };
  }, [leafletReady]);

  // 3. Ganti tipe peta (Street / Satelit)
  useEffect(() => {
    if (!mapInstanceRef.current || !tileLayerRef.current) return;
    const url =
      mapType === "satellite"
        ? "https://mt1.google.com/vt/lyrs=y&x={x}&y={y}&z={z}"
        : "https://mt1.google.com/vt/lyrs=m&x={x}&y={y}&z={z}";
    tileLayerRef.current.setUrl(url);
  }, [mapType]);

  // 4. Sinkronisasi & Animasi Halus Marker Mobil (ala GoCar)
  useEffect(() => {
    if (!leafletReady || !mapInstanceRef.current) return;

    const L = window.L;
    const map = mapInstanceRef.current;
    const activeIds = new Set(vehicles.map((v) => v.id));

    // Hapus marker kendaraan yang tidak lagi ada di daftar filter
    markersRef.current.forEach((entry, id) => {
      if (!activeIds.has(id)) {
        if (entry.animFrame) cancelAnimationFrame(entry.animFrame);
        map.removeLayer(entry.marker);
        markersRef.current.delete(id);
      }
    });

    vehicles.forEach((v, idx) => {
      const targetLat = v.last_latitude ?? -6.595024;
      const targetLng = v.last_longitude ?? 106.805541;
      const isSelected = v.id === selectedVehicleId;

      const existing = markersRef.current.get(v.id);

      if (!existing) {
        // Buat marker mobil baru
        const initialHeading = v.gps_status === "moving" ? (idx * 45) % 360 : 0;
        const icon = L.divIcon({
          className: "caruhun-car-marker",
          html: buildCarMarkerHtml(v, isSelected, initialHeading),
          iconSize: [0, 0],
          iconAnchor: [0, 0],
        });

        const marker = L.marker([targetLat, targetLng], { icon, zIndexOffset: isSelected ? 1000 : 100 }).addTo(map);
        marker.on("click", () => {
          onSelectVehicle(v);
        });

        markersRef.current.set(v.id, {
          marker,
          lat: targetLat,
          lng: targetLng,
          heading: initialHeading,
        });
      } else {
        // Update posisi dengan animasi halus (interpolasi seperti GoCar)
        const startLat = existing.lat;
        const startLng = existing.lng;
        const moved = Math.abs(targetLat - startLat) > 0.000005 || Math.abs(targetLng - startLng) > 0.000005;

        const nextHeading = moved
          ? calculateBearing(startLat, startLng, targetLat, targetLng)
          : existing.heading;

        // Update tampilan ikon (status / nopol / selected / heading)
        const newIcon = L.divIcon({
          className: "caruhun-car-marker",
          html: buildCarMarkerHtml(v, isSelected, nextHeading),
          iconSize: [0, 0],
          iconAnchor: [0, 0],
        });
        existing.marker.setIcon(newIcon);
        existing.marker.setZIndexOffset(isSelected ? 1000 : 100);
        existing.heading = nextHeading;

        // Re-bind click listener dengan data terbaru
        existing.marker.off("click");
        existing.marker.on("click", () => {
          onSelectVehicle(v);
        });

        if (moved) {
          if (existing.animFrame) cancelAnimationFrame(existing.animFrame);

          const duration = 1400; // Animasi meluncur 1.4 detik
          const startTime = performance.now();

          const animate = (now: number) => {
            const elapsed = now - startTime;
            const progress = Math.min(1, elapsed / duration);
            // Ease out cubic
            const ease = 1 - Math.pow(1 - progress, 3);

            const currentLat = startLat + (targetLat - startLat) * ease;
            const currentLng = startLng + (targetLng - startLng) * ease;

            existing.marker.setLatLng([currentLat, currentLng]);
            existing.lat = currentLat;
            existing.lng = currentLng;

            if (progress < 1) {
              existing.animFrame = requestAnimationFrame(animate);
            } else {
              existing.lat = targetLat;
              existing.lng = targetLng;
            }
          };

          existing.animFrame = requestAnimationFrame(animate);
        }
      }
    });
  }, [vehicles, selectedVehicleId, leafletReady, onSelectVehicle]);

  // 5. Terbang halus (flyTo) saat user memilih mobil dari daftar kanan
  useEffect(() => {
    if (!leafletReady || !mapInstanceRef.current || !selectedVehicleId) return;
    const target = vehicles.find((v) => v.id === selectedVehicleId);
    if (!target) return;
    mapInstanceRef.current.flyTo([target.last_latitude, target.last_longitude], 15, {
      duration: 0.7,
    });
  }, [selectedVehicleId, leafletReady]);

  const handleFitAll = () => {
    if (!mapInstanceRef.current || vehicles.length === 0) return;
    const L = window.L;
    const bounds = L.latLngBounds(
      vehicles.map((v) => [v.last_latitude ?? -6.595024, v.last_longitude ?? 106.805541])
    );
    mapInstanceRef.current.fitBounds(bounds, { padding: [50, 50], maxZoom: 14 });
  };

  const handleViewIndonesia = () => {
    if (!mapInstanceRef.current) return;
    mapInstanceRef.current.flyTo([-2.5489, 118.0149], 5, { duration: 0.8 });
  };

  return (
    <div className="relative w-full h-[420px] bg-slate-100 overflow-hidden">
      {/* Container Peta Leaflet */}
      <div ref={mapContainerRef} className="w-full h-full z-0" />

      {/* Loading State */}
      {!leafletReady && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-100 text-slate-500 text-xs gap-2 z-20">
          <span className="material-symbols-outlined animate-spin text-2xl text-amber-600">sync</span>
          <span>Memuat Peta Interaktif Armada...</span>
        </div>
      )}

      {/* Kontrol Peta Kanan Atas: Mode Satelit, 1 Indonesia & Lihat Semua */}
      <div className="absolute top-3 right-3 z-10 flex flex-wrap items-center justify-end gap-1.5">
        <button
          type="button"
          onClick={handleViewIndonesia}
          className="px-3 py-1.5 rounded-xl bg-white/95 hover:bg-white text-slate-800 border border-slate-200 shadow-md text-[11px] font-bold flex items-center gap-1.5 cursor-pointer transition-all">
          <span className="material-symbols-outlined text-sm text-rose-600">public</span>
          <span>1 Indonesia</span>
        </button>

        <button
          type="button"
          onClick={handleFitAll}
          className="px-3 py-1.5 rounded-xl bg-white/95 hover:bg-white text-slate-800 border border-slate-200 shadow-md text-[11px] font-bold flex items-center gap-1.5 cursor-pointer transition-all">
          <span className="material-symbols-outlined text-sm text-amber-600">zoom_out_map</span>
          <span>Lihat Semua ({vehicles.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setMapType((prev) => (prev === "street" ? "satellite" : "street"))}
          className="px-3 py-1.5 rounded-xl bg-white/95 hover:bg-white text-slate-800 border border-slate-200 shadow-md text-[11px] font-bold flex items-center gap-1.5 cursor-pointer transition-all">
          <span className="material-symbols-outlined text-sm text-slate-600">
            {mapType === "street" ? "satellite_alt" : "map"}
          </span>
          <span>{mapType === "street" ? "Satelit" : "Peta Jalan"}</span>
        </button>
      </div>

      {/* Legenda Kiri Bawah */}
      <div className="absolute bottom-3 left-3 z-10 bg-white/95 backdrop-blur-xs border border-slate-200 rounded-xl px-3 py-1.5 shadow-md flex items-center gap-3 text-[10px] font-bold text-slate-700">
        <span className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 inline-block" />
          Bergerak
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-amber-500 inline-block" />
          Parkir
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-slate-400 inline-block" />
          Offline
        </span>
      </div>
    </div>
  );
}
