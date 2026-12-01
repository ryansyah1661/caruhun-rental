"use client";

import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";

export type UnitStatus = "Tersedia" | "Dipesan" | "Disewa" | "Servis" | "Selesai";

export interface CalendarBooking {
  id: string;
  bookingCode: string;
  renterName: string;
  renterPhone: string;
  customerCategory: "CTN" | "RTR" | string;
  serviceType: "LK" | "Driver" | "Bandara" | string;
  packageType?: string;
  unitName: string;
  unitCode?: string;
  shortNopol: string;
  date: number;
  month: number; // 0 = Januari
  year: number;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  startDateFull: string;
  endDateFull: string;
  durationDays: number;
  duration: string;
  totalAmount: number;
  depositAmount: number;
  paymentStatus: "Lunas" | "Belum Lunas" | string;
  status: UnitStatus;
  category?: string;
  notes?: string;
}

export interface BookingResponse {
  bookings: CalendarBooking[];
}

export interface BookingVehicleOption {
  id: string;
  name: string;
  plate_number: string;
  category: string;
  transmission: string;
  status: string;
  daily_price: number;
  price_12h: number;
  price_30d: number;
  driver_price_12h: number;
  driver_price_24h: number;
  airport_cgk: number;
  airport_hlp: number;
  airport_whoosh: number;
}

export interface BookingCustomerOption {
  id: string;
  name: string;
  phone: string;
  category: string;
  id_number: string | null;
  license_number: string | null;
  kk_number: string | null;
  address: string | null;
}

export interface BookingFormOptionsResponse {
  vehicles: BookingVehicleOption[];
  customers: BookingCustomerOption[];
  official_whatsapp: string;
}

export function useBookings(month?: number, year?: number) {
  return useQuery<BookingResponse>({
    queryKey: ["admin", "bookings", month, year],
    queryFn: async () => {
      const response = await api.get<BookingResponse>("/admin/bookings", {
        params: month && year ? { month, year } : undefined,
      });
      return response.data;
    },
    refetchInterval: 30000,
    refetchOnWindowFocus: false,
  });
}

export function useBookingFormOptions() {
  return useQuery<BookingFormOptionsResponse>({
    queryKey: ["admin", "bookings", "form-options"],
    queryFn: async () => {
      const response = await api.get<BookingFormOptionsResponse>("/admin/bookings/form-options");
      return response.data;
    },
    refetchOnWindowFocus: false,
  });
}
