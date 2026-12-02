import React, { useState, useEffect, useCallback } from "react";
import { useTheme } from "../../../context/ThemeContext";
import { fetchLiveTracking } from "../../../utils/transport_api";
import { API_BASE_URL } from "../../../utils/config";
import LiveBusMap from "../LiveBusMap";
import { Badge } from "./TransportCommon";
import { Card, CardHeader, CardTitle, CardContent } from "../../ui/card";
import { Button } from "../../ui/button";
import { SkeletonCard } from "../../ui/skeleton";
import { Radio, Bus, RefreshCw, MapPin, Sunrise, Sunset } from "lucide-react";

const TransportTracking: React.FC = () => {
  const { theme } = useTheme();
  const [loading, setLoading] = useState(true);
  const [liveTrips, setLiveTrips] = useState<any[]>([]);
  const [wsConnected, setWsConnected] = useState(false);

  const loadLiveTrips = useCallback(async () => {
    setLoading(true);
    try {
      const live = await fetchLiveTracking();
      if (live.success) setLiveTrips(live.trips || []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadLiveTrips();
  }, [loadLiveTrips]);

  useEffect(() => {
    const token = sessionStorage.getItem("access_token") || localStorage.getItem("access_token");
    if (!token) return;

    const wsProtocol = API_BASE_URL.startsWith("https") ? "wss://" : "ws://";
    const wsBaseUrl = API_BASE_URL.replace(/^https?:\/\//, wsProtocol);
    const wsUrl = `${wsBaseUrl}/ws/transport/admin/?token=${token}`;

    let ws: WebSocket | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let isMounted = true;

    const connect = () => {
      if (!isMounted) return;
      ws = new WebSocket(wsUrl);
      ws.onopen = () => { if (isMounted) setWsConnected(true); };
      ws.onclose = () => {
        if (!isMounted) return;
        setWsConnected(false);
        reconnectTimer = setTimeout(connect, 5000);
      };
      ws.onerror = () => { ws?.close(); };
      ws.onmessage = async (event) => {
        try {
          const msg = JSON.parse(event.data);
          if (msg.event === "bus_location_update") {
            setLiveTrips((prev) =>
              prev.map((t) =>
                t.id === msg.trip_id
                  ? {
                      ...t,
                      current_latitude: msg.latitude,
                      current_longitude: msg.longitude,
                      last_updated: msg.updated_at || new Date().toISOString(),
                    }
                  : t
              )
            );
          } else if (msg.event === "trip_status_update") {
            const live = await fetchLiveTracking();
            if (isMounted && live.success) setLiveTrips(live.trips || []);
          }
        } catch {
          // Ignore malformed payloads
        }
      };
    };

    connect();
    return () => {
      isMounted = false;
      setWsConnected(false);
      if (reconnectTimer) clearTimeout(reconnectTimer);
      ws?.close();
    };
  }, []);

  const bg = theme === 'dark' ? 'bg-background text-foreground' : 'bg-gray-50 text-gray-900';
  const cardBg = theme === 'dark' ? 'bg-card border-border text-foreground' : 'bg-white border-gray-200 text-gray-900';

  return (
    <div id="transport-tracking-header" className="space-y-6">

      <Card className={`border overflow-hidden shadow-sm backdrop-blur-sm ${cardBg}`}>
        <CardHeader className="p-2 md:p-4 pb-3 md:pb-4 border-b border-inherit">
          <CardTitle id="transport-tracking-title-row" className="text-lg font-semibold flex items-center">
            Running Fleet
          </CardTitle>
        </CardHeader>
        <CardContent className="p-2 md:p-4">
          {loading ? (
            <SkeletonCard className="w-full h-80" />
          ) : liveTrips.length === 0 ? (
            <div className={`flex flex-col items-center justify-center py-12 px-6 text-center border-2 border-dashed rounded-2xl transition-all duration-300 ${theme === 'dark' ? 'border-border bg-card/30 text-muted-foreground' : 'border-gray-200 bg-gray-50/50 text-gray-500'}`}>
              <div className={`p-4 rounded-full mb-4 ${theme === 'dark' ? 'bg-primary/20 text-primary' : 'bg-primary/10 text-primary'}`}>
                <Bus size={32} className="opacity-80" />
              </div>
              <h3 className={`text-base font-semibold mb-1 ${theme === 'dark' ? 'text-foreground' : 'text-gray-900'}`}>No Active Trips Running</h3>
              <p className="max-w-md text-xs leading-relaxed opacity-80">
                No buses are currently running active trips on campus routes. Location updates will appear live when transit begins.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-6">
              {liveTrips.map((t: any) => (
                <div key={t.id} className="py-5 border-b border-gray-100 dark:border-border last:border-b-0 first:pt-0 last:pb-0">
                  <div className="flex items-center justify-between pb-3 border-b border-gray-100 dark:border-border">
                    <div>
                      <p className="font-bold text-base text-primary">{t.route_details?.route_name}</p>
                      <p className={`text-xs mt-0.5 ${theme === 'dark' ? 'text-muted-foreground' : 'text-gray-500'}`}>
                        Bus No: <b>{t.bus_details?.bus_number}</b> · Driver: <b>{t.driver_details?.first_name} {t.driver_details?.last_name}</b>
                      </p>
                    </div>
                    <Badge color="running">
                      {t.trip_type === 'morning' ? (
                        <span className="flex items-center gap-1">
                          Morning <Sunrise className="w-3.5 h-3.5" />
                        </span>
                      ) : (
                        <span className="flex items-center gap-1">
                          Evening <Sunset className="w-3.5 h-3.5" />
                        </span>
                      )}
                    </Badge>
                  </div>
                  {t.current_latitude && t.current_longitude && (
                    <div className="mt-4 border rounded-2xl overflow-hidden shadow-sm">
                      <LiveBusMap
                        latitude={t.current_latitude}
                        longitude={t.current_longitude}
                        busLabel={`Bus ${t.bus_details?.bus_number || ""}`}
                        lastUpdated={t.last_updated}
                        height="300px"
                        isLiveConnected={wsConnected}
                      />
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
};

export default TransportTracking;
