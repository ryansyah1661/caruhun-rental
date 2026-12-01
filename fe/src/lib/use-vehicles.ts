"use client";

import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";

export interface VehicleItem {
  id: string;
  name: string;
  brand?: string;
  model?: string;
  nopol: string;
  category: string;
  transmission: string;
  year: number;
  status: "Tersedia" | "Disewa" | "Dipesan" | "Servis" | "Cuci";
  daily_price?: number;
  odometer: string;
  current_km: number;
  next_service_km: number | null;
  km_to_service: number | null;
  service_warning: "urgent" | "soon" | "ok" | null;
  notes?: string;
  gps_device_id?: string | null;
  gps_provider?: string;
  gps_status?: string;
}

export interface VehicleResponse {
  vehicles: VehicleItem[];
  total: number;
  stats?: {
    total: number;
    available: number;
    rented: number;
    maintenance: number;
    washing: number;
    service_alerts?: number;
  };
}

export function useVehicles() {
  return useQuery<VehicleResponse>({
    queryKey: ["admin", "vehicles"],
    queryFn: async () => {
      const response = await api.get<VehicleResponse>("/admin/vehicles");
      return response.data;
    },
    refetchInterval: 30000,
    refetchOnWindowFocus: false,
  });
}
