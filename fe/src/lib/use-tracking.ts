"use client";

import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";

export interface GpsVehicleItem {
  id: string;
  name: string;
  brand: string;
  model: string;
  nopol: string;
  category: string;
  status: string;
  rawStatus: string;
  current_customer: string | null;
  gps_device_id: string | null;
  gps_provider: string;
  gps_status: "moving" | "parked" | "offline" | "uninstalled";
  engine_status: "on" | "off";
  last_latitude: number;
  last_longitude: number;
  last_speed: number;
  last_location_name: string;
  last_gps_updated_at: string;
  last_gps_timestamp: string | null;
  gps_sim_number: string | null;
  has_gps: boolean;
}

export interface IopGpsDeviceItem {
  imei: string;
  device_name: string;
  device_type: string;
  sim_number: string | null;
  license_number: string | null;
  iop_status: string;
  linked_vehicle: {
    id: string;
    name: string;
    nopol: string;
  } | null;
}

export interface TrackingResponse {
  vehicles: GpsVehicleItem[];
  stats: {
    total: number;
    with_gps: number;
    moving: number;
    parked: number;
    offline: number;
  };
  provider: string;
  iopgps_appid?: string;
  api_status: string;
  message: string;
}

export function useTracking(autoRefresh: boolean = false) {
  return useQuery<TrackingResponse>({
    queryKey: ["admin", "tracking"],
    queryFn: async () => {
      const response = await api.get<TrackingResponse>("/admin/tracking");
      return response.data;
    },
    // Matikan auto-refresh background secara default agar halaman tidak kedip/refresh sendiri
    // Saat Mode Live diaktifkan, tarik posisi tiap 5 detik (marker meluncur halus tanpa reload peta)
    refetchInterval: autoRefresh ? 5000 : false,
    refetchOnWindowFocus: false, // Jangan reload saat klik tab/window
    retry: 1,
  });
}
