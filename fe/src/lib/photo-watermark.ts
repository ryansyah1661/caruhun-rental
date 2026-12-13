"use client";

async function getLocationLabel(): Promise<string> {
  if (typeof navigator === "undefined" || !navigator.geolocation) {
    return "Lokasi GPS tidak tersedia";
  }

  try {
    const pos = await new Promise<GeolocationPosition>((resolve, reject) => {
      navigator.geolocation.getCurrentPosition(resolve, reject, {
        enableHighAccuracy: true,
        timeout: 3500,
        maximumAge: 60000,
      });
    });

    const lat = pos.coords.latitude;
    const lng = pos.coords.longitude;

    if (navigator.onLine) {
      try {
        const res = await fetch(
          `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&zoom=17&addressdetails=1`,
          { signal: AbortSignal.timeout(3000) }
        );
        if (res.ok) {
          const data = await res.json();
          const addr = data?.address || {};
          const parts = [
            addr.road || addr.pedestrian || addr.suburb,
            addr.village || addr.city_district || addr.town,
            addr.city || addr.county || addr.state,
          ].filter(Boolean);
          if (parts.length > 0) {
            return parts.join(", ");
          }
          if (data?.display_name) {
            return String(data.display_name).split(",").slice(0, 3).join(",").trim();
          }
        }
      } catch {
        // Fallback ke koordinat jika reverse geocoding gagal/lambat
      }
    }

    return `GPS: ${lat.toFixed(5)}, ${lng.toFixed(5)}`;
  } catch {
    return "Caruhun Trans • Dokumentasi Lapangan";
  }
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err);
    img.src = src;
  });
}

/**
 * Membaca file foto lalu menempelkan watermark ala Timemark
 * (Logo Caruhun, Jam, Hari/Tanggal, dan Lokasi GPS) menggunakan HTML5 Canvas.
 */
export async function fileToWatermarkedBase64(file: File): Promise<string> {
  const objectUrl = URL.createObjectURL(file);

  try {
    const [photoImg, locationText, logoImg] = await Promise.all([
      loadImage(objectUrl),
      getLocationLabel(),
      loadImage("/images/logo.png").catch(() => null),
    ]);

    // Batasi lebar maksimal 1440px agar ukuran file tetap ringan saat upload / simpan offline
    const maxW = 1440;
    const scale = photoImg.width > maxW ? maxW / photoImg.width : 1;
    const width = Math.round(photoImg.width * scale);
    const height = Math.round(photoImg.height * scale);

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      return objectUrl;
    }

    // 1. Gambar foto asli
    ctx.drawImage(photoImg, 0, 0, width, height);

    // 2. Gradasi gelap di bagian bawah agar teks watermark terbaca jelas
    const barHeight = Math.max(130, Math.round(height * 0.24));
    const grad = ctx.createLinearGradient(0, height - barHeight, 0, height);
    grad.addColorStop(0, "rgba(15, 23, 42, 0)");
    grad.addColorStop(0.45, "rgba(15, 23, 42, 0.55)");
    grad.addColorStop(1, "rgba(15, 23, 42, 0.88)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, height - barHeight, width, barHeight);

    const pad = Math.max(18, Math.round(width * 0.03));
    const now = new Date();
    const timeStr = new Intl.DateTimeFormat("id-ID", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).format(now);
    const dateStr = new Intl.DateTimeFormat("id-ID", {
      weekday: "long",
      day: "2-digit",
      month: "long",
      year: "numeric",
    }).format(now);

    const timeFontSize = Math.max(26, Math.round(width * 0.048));
    const subFontSize = Math.max(12, Math.round(width * 0.019));
    const locY = height - pad;
    const timeY = locY - subFontSize * 1.7;

    // 3. Logo Caruhun di atas jam
    if (logoImg) {
      const logoSize = Math.max(30, Math.round(width * 0.055));
      ctx.drawImage(logoImg, pad, timeY - timeFontSize - logoSize - 8, logoSize, logoSize);
    }

    // 4. Jam besar + Hari & Tanggal di sebelahnya
    ctx.fillStyle = "#ffffff";
    ctx.font = `800 ${timeFontSize}px sans-serif`;
    ctx.textBaseline = "bottom";
    ctx.fillText(timeStr, pad, timeY);

    const timeWidth = ctx.measureText(timeStr).width;
    ctx.fillStyle = "#fbbf24"; // amber-400
    ctx.fillRect(pad + timeWidth + 12, timeY - timeFontSize * 0.85, 3, timeFontSize * 0.8);

    ctx.fillStyle = "#f8fafc";
    ctx.font = `700 ${subFontSize}px sans-serif`;
    ctx.fillText(dateStr, pad + timeWidth + 24, timeY - 4);

    // 5. Lokasi GPS di baris paling bawah
    ctx.fillStyle = "#e2e8f0";
    ctx.font = `600 ${subFontSize}px sans-serif`;
    ctx.fillText(locationText, pad, locY, width - pad * 2);

    return canvas.toDataURL("image/jpeg", 0.88);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
