import React from "react";
import { Badge } from "../ui/badge";
import { ShieldAlert, ShieldCheck, Mic, Camera, Maximize2, ArrowLeftRight } from "lucide-react";

export interface MCQViolationLog {
  type: string;
  at: string;
  detail?: string;
}

interface MCQMonitoringLogsProps {
  logs?: MCQViolationLog[];
  tabSwitchCount?: number;
  fullscreenExitCount?: number;
}

const VIOLATION_META: Record<
  string,
  { label: string; badgeClass: string; icon: React.ReactNode }
> = {
  tab_switch: {
    label: "Tab Switch",
    badgeClass: "border-red-500/50 bg-red-500/10 text-red-600 dark:text-red-400",
    icon: <ArrowLeftRight className="w-3 h-3" />,
  },
  window_blur: {
    label: "Window Focus Lost",
    badgeClass: "border-red-500/50 bg-red-500/10 text-red-600 dark:text-red-400",
    icon: <ArrowLeftRight className="w-3 h-3" />,
  },
  fullscreen_exit: {
    label: "Fullscreen Exit",
    badgeClass: "border-orange-500/50 bg-orange-500/10 text-orange-600 dark:text-orange-400",
    icon: <Maximize2 className="w-3 h-3" />,
  },
  mic_threshold: {
    label: "Mic Threshold Exceeded",
    badgeClass: "border-amber-500/50 bg-amber-500/10 text-amber-700 dark:text-amber-300",
    icon: <Mic className="w-3 h-3" />,
  },
  face_turned: {
    label: "Face Turned Away",
    badgeClass: "border-purple-500/50 bg-purple-500/10 text-purple-600 dark:text-purple-400",
    icon: <Camera className="w-3 h-3" />,
  },
  face_moved: {
    label: "Face Moved",
    badgeClass: "border-purple-500/50 bg-purple-500/10 text-purple-600 dark:text-purple-400",
    icon: <Camera className="w-3 h-3" />,
  },
  face_missing: {
    label: "Face Not Visible",
    badgeClass: "border-rose-500/50 bg-rose-500/10 text-rose-600 dark:text-rose-400",
    icon: <Camera className="w-3 h-3" />,
  },
  multiple_faces: {
    label: "Multiple Faces Detected",
    badgeClass: "border-red-600/50 bg-red-600/10 text-red-700 dark:text-red-300",
    icon: <Camera className="w-3 h-3" />,
  },
};

export const MCQMonitoringLogs: React.FC<MCQMonitoringLogsProps> = ({
  logs = [],
  tabSwitchCount = 0,
  fullscreenExitCount = 0,
}) => {
  const safeLogs = Array.isArray(logs) ? logs : [];
  const counts = safeLogs.reduce<Record<string, number>>((acc, item) => {
    const key = item.type || "unknown";
    acc[key] = (acc[key] || 0) + 1;
    return acc;
  }, {});

  const micCount = counts.mic_threshold || 0;
  const faceCount =
    (counts.face_turned || 0) +
    (counts.face_moved || 0) +
    (counts.face_missing || 0) +
    (counts.multiple_faces || 0);
  const effectiveTabCount = Math.max(tabSwitchCount, (counts.tab_switch || 0) + (counts.window_blur || 0));
  const effectiveFsCount = Math.max(fullscreenExitCount, counts.fullscreen_exit || 0);
  const totalCount = Math.max(safeLogs.length, effectiveTabCount + effectiveFsCount + micCount + faceCount);

  if (totalCount === 0) {
    return (
      <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3 flex items-center gap-2 text-xs text-emerald-700 dark:text-emerald-400">
        <ShieldCheck className="w-4 h-4 shrink-0" />
        <span>Monitoring Clean — No proctoring violations recorded during this attempt.</span>
      </div>
    );
  }

  return (
    <div className="rounded-lg border border-red-500/30 bg-red-500/5 p-3 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-red-600 dark:text-red-400">
          <ShieldAlert className="w-4 h-4" />
          <span>Proctoring &amp; Monitoring Logs ({totalCount})</span>
        </div>
        <div className="flex flex-wrap gap-1.5 text-[11px]">
          {effectiveTabCount > 0 && <Badge variant="destructive">Tab/Focus: {effectiveTabCount}</Badge>}
          {effectiveFsCount > 0 && (
            <Badge variant="outline" className="border-orange-500/60 text-orange-600 dark:text-orange-400">
              Fullscreen Exits: {effectiveFsCount}
            </Badge>
          )}
          {micCount > 0 && (
            <Badge variant="outline" className="border-amber-500/60 text-amber-700 dark:text-amber-300">
              Mic Alerts: {micCount}
            </Badge>
          )}
          {faceCount > 0 && (
            <Badge variant="outline" className="border-purple-500/60 text-purple-600 dark:text-purple-400">
              Face Alerts: {faceCount}
            </Badge>
          )}
        </div>
      </div>

      {safeLogs.length > 0 && (
        <div className="max-h-40 overflow-y-auto space-y-1.5 pr-1">
          {safeLogs.map((log, idx) => {
            const meta = VIOLATION_META[log.type] || {
              label: log.type.replace(/_/g, " "),
              badgeClass: "border-border bg-muted text-foreground",
              icon: <ShieldAlert className="w-3 h-3" />,
            };
            let formattedTime = log.at;
            try {
              formattedTime = new Date(log.at).toLocaleTimeString([], {
                hour: "2-digit",
                minute: "2-digit",
                second: "2-digit",
              });
            } catch {
              // keep raw
            }

            return (
              <div
                key={`${log.at}-${idx}`}
                className="flex flex-wrap items-center justify-between gap-2 rounded border bg-background/80 px-2.5 py-1.5 text-xs"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <Badge variant="outline" className={`gap-1 shrink-0 text-[10px] ${meta.badgeClass}`}>
                    {meta.icon}
                    {meta.label}
                  </Badge>
                  {log.detail && (
                    <span className="text-muted-foreground truncate">{log.detail}</span>
                  )}
                </div>
                <span className="text-[11px] text-muted-foreground shrink-0">{formattedTime}</span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
