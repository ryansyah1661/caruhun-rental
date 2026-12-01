"use client";

import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";

export interface DashboardKPI {
  total: number;
  available: number;
  booked: number;
  rented: number;
  maintenance: number;
}

export interface DashboardVehicle {
  id: string;
  name: string;
  nopol: string;
  transmission: string;
  year: number;
  category: string;
  status: "Tersedia" | "Dipesan" | "Disewa" | "Servis";
  odometer: string;
  fuel: string;
  fuelPercentage: number;
  actionText: string;
  actionHref: string;
}

export interface DashboardDeparture {
  id: string;
  time: string;
  unitName: string;
  nopol: string;
  renterName: string;
  type: string;
  status: string;
}

export interface DashboardArrival {
  id: string;
  time: string;
  unitName: string;
  nopol: string;
  renterName: string;
  isOverdue: boolean;
  status: string;
}

export interface DashboardOverdueAlert {
  id: string;
  unitName: string;
  nopol: string;
  renterName: string;
  renterPhone: string | null;
  hoursLate: number;
}

export interface DashboardRentalHistoryItem {
  id: string;
  date: string;
  endDate: string;
  rawDate: string;
  unitName: string;
  nopol: string;
  renterName: string;
  renterPhone: string;
  customerCategory: "RTR" | "CTN" | string;
  serviceType: "LK" | "Driver" | "Bandara" | string;
  totalAmount: number;
  paidAmount: number;
  remainingAmount: number;
  paymentStatus: "Lunas" | "Belum Lunas";
  bookingStatus: string;
}

export interface DashboardData {
  selectedDate: string;
  selectedMonth: number;
  selectedYear: number;
  kpi: DashboardKPI;
  vehicles: DashboardVehicle[];
  departures: DashboardDeparture[];
  arrivals: DashboardArrival[];
  overdueAlerts: DashboardOverdueAlert[];
  rentalHistory: DashboardRentalHistoryItem[];
}

export function useDashboard(date?: string, month?: number, year?: number) {
  return useQuery<DashboardData>({
    queryKey: ["admin", "dashboard", date, month, year],
    queryFn: async () => {
      const response = await api.get<DashboardData>("/admin/dashboard", {
        params: {
          ...(date ? { date } : {}),
          ...(month ? { month } : {}),
          ...(year ? { year } : {}),
        },
      });
      return response.data;
    },
    refetchInterval: 30000,
    refetchOnWindowFocus: false,
  });
}
