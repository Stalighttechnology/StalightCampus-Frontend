import React, { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { MapPin, Radio } from "lucide-react";

interface StopItem {
  id?: number;
  stop_name: string;
  latitude?: number | string | null;
  longitude?: number | string | null;
  sequence_order?: number;
}

interface LiveBusMapProps {
  latitude: number | string;
  longitude: number | string;
  busLabel?: string;
  lastUpdated?: string | null;
  stops?: StopItem[];
  height?: string;
  isLiveConnected?: boolean;
}

const LiveBusMap: React.FC<LiveBusMapProps> = ({
  latitude,
  longitude,
  busLabel = "College Bus",
  lastUpdated,
  stops = [],
  height = "260px",
  isLiveConnected = false,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const busMarkerRef = useRef<L.Marker | null>(null);
  const stopsLayerRef = useRef<L.LayerGroup | null>(null);

  const latNum = typeof latitude === "string" ? parseFloat(latitude) : latitude;
  const lngNum = typeof longitude === "string" ? parseFloat(longitude) : longitude;
  const hasValidCoords = Number.isFinite(latNum) && Number.isFinite(lngNum);

  useEffect(() => {
    if (!containerRef.current || !hasValidCoords || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [latNum, lngNum],
      zoom: 15,
      zoomControl: true,
    });

    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap contributors",
      maxZoom: 19,
    }).addTo(map);

    const busIcon = L.divIcon({
      className: "live-bus-div-icon",
      html: `
        <div style="position:relative;display:flex;align-items:center;justify-content:center;width:36px;height:36px;">
          <span style="position:absolute;width:34px;height:34px;border-radius:9999px;background:rgba(16,185,129,0.28);animation:ping 1.5s cubic-bezier(0,0,0.2,1) infinite;"></span>
          <span style="position:relative;display:flex;align-items:center;justify-content:center;width:28px;height:28px;border-radius:9999px;background:#059669;color:#ffffff;border:2px solid #ffffff;box-shadow:0 2px 8px rgba(0,0,0,0.35);font-size:14px;">🚌</span>
        </div>
      `,
      iconSize: [36, 36],
      iconAnchor: [18, 18],
    });

    const marker = L.marker([latNum, lngNum], { icon: busIcon }).addTo(map);
    marker.bindPopup(`<strong>${busLabel}</strong>`);

    const stopsGroup = L.layerGroup().addTo(map);

    mapRef.current = map;
    busMarkerRef.current = marker;
    stopsLayerRef.current = stopsGroup;

    return () => {
      map.remove();
      mapRef.current = null;
      busMarkerRef.current = null;
      stopsLayerRef.current = null;
    };
  }, [hasValidCoords]);

  // Smoothly move bus marker without reloading map tiles
  useEffect(() => {
    if (!hasValidCoords || !mapRef.current || !busMarkerRef.current) return;
    const nextLatLng = L.latLng(latNum, lngNum);
    busMarkerRef.current.setLatLng(nextLatLng);
    busMarkerRef.current.setPopupContent(`<strong>${busLabel}</strong><br/>${latNum.toFixed(5)}, ${lngNum.toFixed(5)}`);
    mapRef.current.panTo(nextLatLng, { animate: true, duration: 0.75 });
  }, [latNum, lngNum, busLabel, hasValidCoords]);

  // Render route stops if coordinates are configured
  useEffect(() => {
    if (!stopsLayerRef.current) return;
    stopsLayerRef.current.clearLayers();

    stops.forEach((stop) => {
      const sLat = typeof stop.latitude === "string" ? parseFloat(stop.latitude) : stop.latitude;
      const sLng = typeof stop.longitude === "string" ? parseFloat(stop.longitude) : stop.longitude;
      if (sLat != null && sLng != null && Number.isFinite(sLat) && Number.isFinite(sLng)) {
        const stopIcon = L.divIcon({
          className: "bus-stop-div-icon",
          html: `<div style="width:12px;height:12px;border-radius:9999px;background:#f59e0b;border:2px solid #ffffff;box-shadow:0 1px 4px rgba(0,0,0,0.35);"></div>`,
          iconSize: [12, 12],
          iconAnchor: [6, 6],
        });
        L.marker([sLat, sLng], { icon: stopIcon })
          .bindPopup(`<strong>Stop ${stop.sequence_order ?? ""}:</strong> ${stop.stop_name}`)
          .addTo(stopsLayerRef.current!);
      }
    });
  }, [stops]);

  if (!hasValidCoords) return null;

  return (
    <div className="w-full overflow-hidden">
      <div className="bg-emerald-500/10 px-3 py-2 border-b border-emerald-200 dark:border-emerald-800/60 flex items-center justify-between text-xs">
        <div className="flex items-center gap-2 font-semibold text-emerald-700 dark:text-emerald-300">
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] tracking-wide uppercase">
            <Radio size={10} className={isLiveConnected ? "animate-pulse" : ""} />
            {isLiveConnected ? "Live" : "Active"}
          </span>
          <span className="flex items-center gap-1">
            <MapPin size={12} />
            {latNum.toFixed(5)}, {lngNum.toFixed(5)}
          </span>
        </div>
        {lastUpdated && (
          <span className="text-[11px] opacity-75">
            Updated {new Date(lastUpdated).toLocaleTimeString()}
          </span>
        )}
      </div>
      <div ref={containerRef} style={{ width: "100%", height }} className="z-0" />
    </div>
  );
};

export default LiveBusMap;
