import React, { useState, useEffect, useCallback, useRef } from "react";
import { useTheme } from "../../context/ThemeContext";
import { useToast } from "../../hooks/use-toast";
import { getTerm } from "../../utils/institutionConfig";
import {
  fetchStudentMCQTests,
  startStudentMCQTest,
  autosaveStudentMCQTest,
  submitStudentMCQTest,
  fetchStudentMCQResult,
} from "../../utils/mcq_api";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "../ui/card";
import { Button } from "../ui/button";
import { Badge } from "../ui/badge";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "../ui/dialog";
import { SkeletonList } from "../ui/skeleton";
import { MCQQuestionBreakdown } from "../common/MCQQuestionBreakdown";
import { MCQMonitoringLogs } from "../common/MCQMonitoringLogs";
import {
  ClipboardCheck,
  Clock,
  ShieldAlert,
  Play,
  Eye,
  Flag,
  ChevronLeft,
  ChevronRight,
  Award,
  Loader2,
  AlertTriangle,
  Camera,
  Mic,
  Maximize2,
  CheckCircle2,
} from "lucide-react";

const formatTimer = (sec: number) => {
  const safe = Math.max(0, Math.floor(sec));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  if (h > 0) {
    return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  }
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
};

const StudentMCQTests: React.FC = () => {
  const { theme } = useTheme();
  const { toast } = useToast();
  const semTerm = getTerm("semester") || "Semester";

  const [tests, setTests] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState<any>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  // Instructions modal
  const [introTest, setIntroTest] = useState<any>(null);
  const [starting, setStarting] = useState(false);

  // Active exam state
  const [activeExam, setActiveExam] = useState<any>(null);
  const [examQuestions, setExamQuestions] = useState<any[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [markedForReview, setMarkedForReview] = useState<number[]>([]);
  const [visitedIds, setVisitedIds] = useState<number[]>([]);
  const [remainingSeconds, setRemainingSeconds] = useState(0);
  const [tabWarnings, setTabWarnings] = useState(0);
  const [micWarnings, setMicWarnings] = useState(0);
  const [cameraWarnings, setCameraWarnings] = useState(0);
  const [cameraActive, setCameraActive] = useState(false);
  const [micActive, setMicActive] = useState(false);
  const [micLevel, setMicLevel] = useState(0);
  const [proctorStatus, setProctorStatus] = useState<string>("Initializing...");
  const [isFullscreen, setIsFullscreen] = useState<boolean>(Boolean(document.fullscreenElement));
  const [proctorConsent, setProctorConsent] = useState(false);
  const [precheckReady, setPrecheckReady] = useState(false);
  const [precheckLoading, setPrecheckLoading] = useState(false);
  const [precheckError, setPrecheckError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [confirmSubmitOpen, setConfirmSubmitOpen] = useState(false);

  // Result modal
  const [resultOpen, setResultOpen] = useState(false);
  const [resultLoading, setResultLoading] = useState(false);
  const [resultData, setResultData] = useState<any>(null);

  const answersRef = useRef(answers);
  const reviewRef = useRef(markedForReview);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const precheckVideoRef = useRef<HTMLVideoElement | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const mediaPromptingRef = useRef(false);
  const pendingViolationsRef = useRef<Array<{ type: string; detail?: string; at: string }>>([]);
  const tabWarningsRef = useRef(0);
  const micWarningsRef = useRef(0);
  const cameraWarningsRef = useRef(0);
  answersRef.current = answers;
  reviewRef.current = markedForReview;

  const stopProctoringMedia = useCallback(() => {
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
    setCameraActive(false);
    setMicActive(false);
    setMicLevel(0);
    setPrecheckReady(false);
  }, []);

  const closeIntroDialog = useCallback(() => {
    setIntroTest(null);
    setProctorConsent(false);
    setPrecheckError(null);
    stopProctoringMedia();
  }, [stopProctoringMedia]);

  const requestPrecheckPermissions = useCallback(async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      setPrecheckError("Your browser does not support camera/microphone access.");
      return false;
    }
    setPrecheckLoading(true);
    setPrecheckError(null);
    mediaPromptingRef.current = true;
    try {
      stopProctoringMedia();
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user", width: { ideal: 320 }, height: { ideal: 240 } },
        audio: true,
      });
      mediaStreamRef.current = stream;
      const hasVideo = stream.getVideoTracks().some((t) => t.readyState === "live");
      const hasAudio = stream.getAudioTracks().some((t) => t.readyState === "live");
      setCameraActive(hasVideo);
      setMicActive(hasAudio);
      setPrecheckReady(hasVideo && hasAudio);
      if (precheckVideoRef.current) {
        precheckVideoRef.current.srcObject = stream;
        precheckVideoRef.current.play().catch(() => {});
      }
      return hasVideo && hasAudio;
    } catch (err: any) {
      const msg =
        err?.name === "NotAllowedError" || err?.name === "PermissionDeniedError"
          ? "Camera/Microphone permission was denied. Click the lock/camera icon in your browser address bar, allow Camera & Microphone, and click Retry."
          : err?.name === "NotFoundError"
            ? "No camera or microphone device found on this device."
            : "Could not access camera and microphone. Please check browser permissions.";
      setPrecheckError(msg);
      setPrecheckReady(false);
      return false;
    } finally {
      setPrecheckLoading(false);
      setTimeout(() => {
        mediaPromptingRef.current = false;
      }, 400);
    }
  }, [stopProctoringMedia]);

  const loadTests = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchStudentMCQTests({ page, page_size: 10 });
      if (res.success) {
        setTests(res.tests || []);
        setPagination(res.pagination || null);
      }
    } finally {
      setLoading(false);
    }
  }, [page]);

  useEffect(() => {
    loadTests();
  }, [loadTests]);

  // Keep live clock ticking for "Starts in / Ends in" schedule timers on the test cards
  useEffect(() => {
    if (activeExam) return;
    const t = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(t);
  }, [activeExam]);

  const handleOpenResult = async (testId: number) => {
    setResultOpen(true);
    setResultLoading(true);
    setResultData(null);
    try {
      const res = await fetchStudentMCQResult(testId);
      if (res.success) setResultData(res);
      else toast({ variant: "destructive", title: "Error", description: res.message || "Result unavailable." });
    } finally {
      setResultLoading(false);
    }
  };

  const finishExam = useCallback(
    async (autoReason?: string) => {
      if (!activeExam || submitting) return;
      setSubmitting(true);
      const testId = activeExam.id;
      try {
        stopProctoringMedia();
        if (document.fullscreenElement) {
          document.exitFullscreen?.().catch(() => {});
        }
        const pendingToFlush = pendingViolationsRef.current.splice(0);
        const res = await submitStudentMCQTest(testId, {
          answers: answersRef.current,
          marked_for_review: reviewRef.current,
          violations: pendingToFlush.length > 0 ? pendingToFlush : undefined,
        });
        setActiveExam(null);
        setConfirmSubmitOpen(false);
        loadTests();
        if (res.success) {
          toast({
            title: autoReason ? "Test Auto-Submitted" : "Test Submitted!",
            description: autoReason || `Score: ${res.result.net_score} / ${res.result.max_score}`,
          });
          if (res.result.show_results_immediately) {
            handleOpenResult(testId);
          }
        }
      } finally {
        setSubmitting(false);
      }
    },
    [activeExam, submitting, loadTests]
  );

  const handleStartExam = async (test: any) => {
    if (test.enable_monitoring) {
      if (!proctorConsent) {
        toast({ variant: "destructive", title: "Consent Required", description: "Please accept the proctoring consent checkbox to begin." });
        return;
      }
      const hasLiveStream =
        mediaStreamRef.current &&
        mediaStreamRef.current.getVideoTracks().some((t) => t.readyState === "live") &&
        mediaStreamRef.current.getAudioTracks().some((t) => t.readyState === "live");
      if (!hasLiveStream) {
        const ok = await requestPrecheckPermissions();
        if (!ok) return;
      }
    }
    setStarting(true);
    try {
      if (test.enable_monitoring && test.require_fullscreen) {
        document.documentElement.requestFullscreen?.().catch(() => {});
      }
      const res = await startStudentMCQTest(test.id);
      if (!res.success) {
        toast({ variant: "destructive", title: "Cannot Start Test", description: res.message || "Unavailable." });
        if (res.auto_submitted) loadTests();
        return;
      }
      setIntroTest(null);
      setProctorConsent(false);
      setPrecheckError(null);
      setActiveExam(res.test);
      setExamQuestions(res.questions || []);
      setAnswers(res.attempt.answers || {});
      setMarkedForReview(res.attempt.marked_for_review || []);
      const initTab = res.attempt.tab_warnings ?? ((res.attempt.tab_switch_count || 0) + (res.attempt.fullscreen_exit_count || 0));
      const initMic = res.attempt.mic_warnings ?? 0;
      const initCam = res.attempt.camera_warnings ?? 0;
      tabWarningsRef.current = initTab;
      micWarningsRef.current = initMic;
      cameraWarningsRef.current = initCam;
      pendingViolationsRef.current = [];
      setTabWarnings(initTab);
      setMicWarnings(initMic);
      setCameraWarnings(initCam);
      setIsFullscreen(Boolean(document.fullscreenElement));
      setRemainingSeconds(res.attempt.remaining_seconds || 0);
      setCurrentIndex(0);
      if (res.questions?.length > 0) {
        setVisitedIds([res.questions[0].id]);
      }
    } finally {
      setStarting(false);
    }
  };

  // Countdown timer
  useEffect(() => {
    if (!activeExam) return;
    if (remainingSeconds <= 0) {
      finishExam("Time expired. Your test has been auto-submitted.");
      return;
    }
    const timer = setInterval(() => {
      setRemainingSeconds((s) => Math.max(0, s - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [activeExam, remainingSeconds <= 0]);

  // Scalable periodic autosave + batched violation sync every 30 seconds
  useEffect(() => {
    if (!activeExam) return;
    const interval = setInterval(async () => {
      try {
        const batch = pendingViolationsRef.current.splice(0);
        const res = await autosaveStudentMCQTest(activeExam.id, {
          answers: answersRef.current,
          marked_for_review: reviewRef.current,
          violations: batch.length > 0 ? batch : undefined,
        });
        if (typeof res.tab_warnings === "number") {
          tabWarningsRef.current = res.tab_warnings;
          setTabWarnings(res.tab_warnings);
        }
        if (typeof res.mic_warnings === "number") {
          micWarningsRef.current = res.mic_warnings;
          setMicWarnings(res.mic_warnings);
        }
        if (typeof res.camera_warnings === "number") {
          cameraWarningsRef.current = res.camera_warnings;
          setCameraWarnings(res.camera_warnings);
        }
        if (res.auto_submitted) {
          finishExam(res.reason === "violation" ? "Auto-submitted due to monitoring violations." : "Time expired.");
        }
      } catch {
        // Ignore transient network errors
      }
    }, 30000);
    return () => clearInterval(interval);
  }, [activeExam]);

  // Strict proctoring listeners (tab switch + window blur + fullscreen exit + mic threshold + face moved/turned/missing/2+ faces)
  useEffect(() => {
    if (!activeExam || !activeExam.enable_monitoring) return;

    let cancelled = false;
    let lastBlurAt = 0;
    const lastCooldowns: Record<string, number> = {};
    let audioCtx: AudioContext | null = null;
    let micTimer: number | null = null;
    let faceTimer: number | null = null;
    const limit = activeExam.max_tab_switches || 3;

    const recordViolation = async (
      violationType:
        | "tab_switch"
        | "window_blur"
        | "fullscreen_exit"
        | "mic_threshold"
        | "face_turned"
        | "face_moved"
        | "face_missing"
        | "multiple_faces",
      violationDetail?: string,
      cooldownMs = 0
    ) => {
      if (cancelled) return;
      const now = Date.now();
      if (cooldownMs > 0 && now - (lastCooldowns[violationType] || 0) < cooldownMs) {
        return;
      }
      lastCooldowns[violationType] = now;

      // Update local category counters immediately (zero API call per event)
      let categoryLabel = "Tab/Focus";
      let categoryCount = 0;
      if (violationType === "mic_threshold") {
        micWarningsRef.current += 1;
        categoryCount = micWarningsRef.current;
        setMicWarnings(categoryCount);
        categoryLabel = "Mic";
      } else if (["face_turned", "face_moved", "face_missing", "multiple_faces"].includes(violationType)) {
        cameraWarningsRef.current += 1;
        categoryCount = cameraWarningsRef.current;
        setCameraWarnings(categoryCount);
        categoryLabel = "Camera/Face";
      } else {
        tabWarningsRef.current += 1;
        categoryCount = tabWarningsRef.current;
        setTabWarnings(categoryCount);
        categoryLabel = "Tab/Fullscreen";
      }

      pendingViolationsRef.current.push({
        type: violationType,
        detail: violationDetail,
        at: new Date().toISOString(),
      });

      const thresholdReached = activeExam.auto_submit_on_violation && categoryCount >= limit;
      if (thresholdReached) {
        // Flush immediately only when threshold is reached for auto-submit
        try {
          const batch = pendingViolationsRef.current.splice(0);
          const res = await autosaveStudentMCQTest(activeExam.id, {
            answers: answersRef.current,
            marked_for_review: reviewRef.current,
            violations: batch,
          });
          if (res.auto_submitted) {
            finishExam(`Maximum ${categoryLabel} warnings (${categoryCount}/${limit}) reached. Test auto-submitted.`);
            return;
          }
        } catch {
          // Will be flushed on submit
        }
      }

      toast({
        variant: "destructive",
        title: `${categoryLabel} Warning (${categoryCount}/${limit})`,
        description: violationDetail || "Monitoring violation recorded.",
      });
    };

    const onVisibility = () => {
      if (document.hidden) {
        lastBlurAt = Date.now();
        recordViolation("tab_switch", "Switched browser tab or minimized window", 2000);
      }
    };
    const onWindowBlur = () => {
      if (mediaPromptingRef.current) return;
      const now = Date.now();
      if (!document.hidden && now - lastBlurAt > 2000) {
        lastBlurAt = now;
        recordViolation("window_blur", "Exam window lost focus", 3000);
      }
    };
    const onFullscreen = () => {
      const fs = Boolean(document.fullscreenElement);
      setIsFullscreen(fs);
      if (activeExam.require_fullscreen && !fs) {
        recordViolation("fullscreen_exit", "Exited fullscreen mode", 2000);
      }
    };
    const blockCopy = (e: Event) => e.preventDefault();
    const blockShortcuts = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      if (
        e.key === "F12" ||
        ((e.ctrlKey || e.metaKey) && e.shiftKey && ["i", "j", "c"].includes(key)) ||
        ((e.ctrlKey || e.metaKey) && ["u", "p", "c", "v", "x"].includes(key))
      ) {
        e.preventDefault();
      }
    };

    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("blur", onWindowBlur);
    document.addEventListener("fullscreenchange", onFullscreen);
    document.addEventListener("copy", blockCopy);
    document.addEventListener("cut", blockCopy);
    document.addEventListener("paste", blockCopy);
    document.addEventListener("contextmenu", blockCopy);
    document.addEventListener("keydown", blockShortcuts);

    // Camera + Microphone + Face Turning Proctoring
    const startMediaProctoring = async () => {
      if (!navigator.mediaDevices?.getUserMedia) {
        setProctorStatus("Camera/Mic unsupported");
        return;
      }
      try {
        let stream = mediaStreamRef.current;
        const alreadyLive =
          stream &&
          stream.getVideoTracks().some((t) => t.readyState === "live") &&
          stream.getAudioTracks().some((t) => t.readyState === "live");

        if (!alreadyLive) {
          mediaPromptingRef.current = true;
          stream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: "user", width: { ideal: 320 }, height: { ideal: 240 } },
            audio: true,
          });
          setTimeout(() => {
            mediaPromptingRef.current = false;
          }, 500);
        }
        if (cancelled || !stream) {
          if (!alreadyLive) stream?.getTracks().forEach((t) => t.stop());
          return;
        }
        mediaStreamRef.current = stream;
        setCameraActive(stream.getVideoTracks().length > 0);
        setMicActive(stream.getAudioTracks().length > 0);
        setProctorStatus("Camera & Mic Active");

        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }

        // 1. Microphone Threshold Detection (RMS > 25%)
        const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
        if (AudioCtx && stream.getAudioTracks().length > 0) {
          audioCtx = new AudioCtx();
          const source = audioCtx.createMediaStreamSource(stream);
          const analyser = audioCtx.createAnalyser();
          analyser.fftSize = 512;
          source.connect(analyser);
          const dataArray = new Uint8Array(analyser.fftSize);
          let loudStreak = 0;
          const MIC_THRESHOLD = 25;

          micTimer = window.setInterval(() => {
            if (cancelled) return;
            analyser.getByteTimeDomainData(dataArray);
            let sumSq = 0;
            for (let i = 0; i < dataArray.length; i++) {
              const norm = (dataArray[i] - 128) / 128;
              sumSq += norm * norm;
            }
            const rms = Math.sqrt(sumSq / dataArray.length);
            const level = Math.min(100, Math.round(rms * 250));
            setMicLevel(level);
            if (level >= MIC_THRESHOLD) {
              loudStreak += 1;
              if (loudStreak >= 2) {
                loudStreak = 0;
                recordViolation(
                  "mic_threshold",
                  `Microphone noise/speech detected (level ${level}% > ${MIC_THRESHOLD}%)`,
                  6000
                );
              }
            } else {
              loudStreak = 0;
            }
          }, 350);
        }

        // 2. Face Turning / Moved / Missing / 2+ Faces Detection (Native FaceDetector + Brave-compatible Canvas Skin Cluster Fallback)
        const FaceDetectorClass = (window as any).FaceDetector;
        const detector = FaceDetectorClass
          ? new FaceDetectorClass({ fastMode: true, maxDetectedFaces: 3 })
          : null;
        const canvas = document.createElement("canvas");
        canvas.width = 64;
        canvas.height = 48;
        const ctx = canvas.getContext("2d", { willReadFrequently: true });
        let missStreak = 0;
        let turnStreak = 0;
        let moveStreak = 0;
        let multiStreak = 0;
        let baseCenter: { x: number; y: number; w: number } | null = null;

        faceTimer = window.setInterval(async () => {
          if (cancelled || !videoRef.current || videoRef.current.readyState < 2) return;
          const video = videoRef.current;

          if (detector) {
            try {
              const faces = await detector.detect(video);
              if (faces.length === 0) {
                turnStreak = 0;
                moveStreak = 0;
                multiStreak = 0;
                missStreak += 1;
                setProctorStatus("Face Missing");
                if (missStreak >= 2) {
                  missStreak = 0;
                  recordViolation("face_missing", "Face not visible in camera", 7000);
                }
              } else if (faces.length >= 2) {
                missStreak = 0;
                turnStreak = 0;
                moveStreak = 0;
                multiStreak += 1;
                setProctorStatus(`${faces.length} Faces`);
                if (multiStreak >= 2) {
                  multiStreak = 0;
                  recordViolation("multiple_faces", `${faces.length} faces detected in camera`, 7000);
                }
              } else {
                missStreak = 0;
                multiStreak = 0;
                const face = faces[0];
                const vw = video.videoWidth || 320;
                const vh = video.videoHeight || 240;
                const box = face.boundingBox;
                const cx = (box.x + box.width / 2) / vw;
                const cy = (box.y + box.height / 2) / vh;
                const normW = box.width / vw;
                if (!baseCenter) baseCenter = { x: cx, y: cy, w: normW };

                let turned = cx < 0.22 || cx > 0.78;
                const moved = Math.abs(cx - baseCenter.x) > 0.22 || Math.abs(cy - baseCenter.y) > 0.22;

                if (!turned && Array.isArray(face.landmarks)) {
                  const eyes = face.landmarks.filter((l: any) => l.type === "eye");
                  const nose = face.landmarks.find((l: any) => l.type === "nose");
                  if (eyes.length === 2 && nose?.locations?.[0]) {
                    const ex1 = eyes[0].locations[0].x;
                    const ex2 = eyes[1].locations[0].x;
                    const minEx = Math.min(ex1, ex2);
                    const maxEx = Math.max(ex1, ex2);
                    const nx = nose.locations[0].x;
                    const eyeSpan = Math.max(1, maxEx - minEx);
                    const noseOffset = Math.abs(nx - (minEx + maxEx) / 2) / eyeSpan;
                    if (nx < minEx || nx > maxEx || noseOffset > 0.35) {
                      turned = true;
                    }
                  }
                }

                if (turned) {
                  moveStreak = 0;
                  turnStreak += 1;
                  setProctorStatus("Face Turned");
                  if (turnStreak >= 2) {
                    turnStreak = 0;
                    recordViolation("face_turned", "Face turned away from screen", 7000);
                  }
                } else if (moved) {
                  turnStreak = 0;
                  moveStreak += 1;
                  setProctorStatus("Face Moved");
                  if (moveStreak >= 2) {
                    moveStreak = 0;
                    recordViolation("face_moved", "Face moved out of center position", 7000);
                  }
                } else {
                  turnStreak = 0;
                  moveStreak = 0;
                  setProctorStatus("Face OK");
                }
              }
            } catch {
              // Ignore transient frame detection error
            }
          } else if (ctx) {
            // Brave / Safari / Firefox compatible 64x48 skin-cluster & asymmetry detector
            ctx.drawImage(video, 0, 0, 64, 48);
            const pixels = ctx.getImageData(0, 0, 64, 48).data;
            const colCounts = new Array<number>(64).fill(0);
            let skinPixels = 0;
            let sumX = 0;
            let sumY = 0;
            let lumaSum = 0;

            for (let y = 0; y < 48; y++) {
              for (let x = 0; x < 64; x++) {
                const idx = (y * 64 + x) * 4;
                const r = pixels[idx];
                const g = pixels[idx + 1];
                const b = pixels[idx + 2];
                lumaSum += 0.299 * r + 0.587 * g + 0.114 * b;
                const maxC = Math.max(r, g, b);
                const minC = Math.min(r, g, b);
                if (r > 60 && g > 35 && b > 20 && r > g && r > b && maxC - minC > 15 && Math.abs(r - g) > 10) {
                  skinPixels++;
                  colCounts[x]++;
                  sumX += x;
                  sumY += y;
                }
              }
            }

            const totalPixels = 64 * 48;
            const avgLuma = lumaSum / totalPixels;
            const skinRatio = skinPixels / totalPixels;

            // Count distinct horizontal face clusters (detects 2+ faces)
            let clusters = 0;
            let inCluster = false;
            let clusterWidth = 0;
            let gap = 0;
            for (let x = 0; x < 64; x++) {
              if (colCounts[x] >= 4) {
                if (!inCluster) {
                  inCluster = true;
                  clusterWidth = 1;
                } else {
                  clusterWidth++;
                }
                gap = 0;
              } else if (inCluster) {
                gap++;
                if (gap >= 4) {
                  if (clusterWidth >= 5) clusters++;
                  inCluster = false;
                  clusterWidth = 0;
                }
              }
            }
            if (inCluster && clusterWidth >= 5) clusters++;

            if (avgLuma < 15 || skinRatio < 0.025) {
              turnStreak = 0;
              moveStreak = 0;
              multiStreak = 0;
              missStreak += 1;
              setProctorStatus("Face Missing");
              if (missStreak >= 2) {
                missStreak = 0;
                recordViolation("face_missing", "Face not visible in camera", 7000);
              }
            } else if (clusters >= 2) {
              missStreak = 0;
              turnStreak = 0;
              moveStreak = 0;
              multiStreak += 1;
              setProctorStatus("2+ Faces");
              if (multiStreak >= 2) {
                multiStreak = 0;
                recordViolation("multiple_faces", "Multiple faces detected in camera", 7000);
              }
            } else {
              missStreak = 0;
              multiStreak = 0;
              const cx = sumX / skinPixels / 64;
              const cy = sumY / skinPixels / 48;
              const activeCols = colCounts.filter((c) => c >= 3).length / 64;
              if (!baseCenter) baseCenter = { x: cx, y: cy, w: activeCols };

              // Compute left/right skin balance around centroid to detect head turning
              const cxCol = Math.round(cx * 64);
              let leftMass = 0;
              let rightMass = 0;
              for (let x = 0; x < 64; x++) {
                if (x < cxCol) leftMass += colCounts[x];
                else if (x > cxCol) rightMass += colCounts[x];
              }
              const asym = Math.abs(leftMass - rightMass) / Math.max(1, leftMass + rightMass);
              const turned = cx < 0.22 || cx > 0.78 || asym > 0.42 || activeCols < baseCenter.w * 0.52;
              const moved = Math.abs(cx - baseCenter.x) > 0.22 || Math.abs(cy - baseCenter.y) > 0.22;

              if (turned) {
                moveStreak = 0;
                turnStreak += 1;
                setProctorStatus("Face Turned");
                if (turnStreak >= 2) {
                  turnStreak = 0;
                  recordViolation("face_turned", "Face turned away from screen", 7000);
                }
              } else if (moved) {
                turnStreak = 0;
                moveStreak += 1;
                setProctorStatus("Face Moved");
                if (moveStreak >= 2) {
                  moveStreak = 0;
                  recordViolation("face_moved", "Face moved out of center position", 7000);
                }
              } else {
                turnStreak = 0;
                moveStreak = 0;
                setProctorStatus("Face OK");
              }
            }
          }
        }, 1500);
      } catch {
        setProctorStatus("Cam/Mic Denied");
        toast({
          variant: "destructive",
          title: "Camera & Microphone Required",
          description: "Please allow camera and microphone permissions for strict proctoring.",
        });
      }
    };

    startMediaProctoring();

    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("blur", onWindowBlur);
      document.removeEventListener("fullscreenchange", onFullscreen);
      document.removeEventListener("copy", blockCopy);
      document.removeEventListener("cut", blockCopy);
      document.removeEventListener("paste", blockCopy);
      document.removeEventListener("contextmenu", blockCopy);
      document.removeEventListener("keydown", blockShortcuts);
      if (micTimer) window.clearInterval(micTimer);
      if (faceTimer) window.clearInterval(faceTimer);
      if (audioCtx) audioCtx.close().catch(() => {});
      stopProctoringMedia();
    };
  }, [activeExam]);

  const goToQuestion = (idx: number) => {
    if (idx < 0 || idx >= examQuestions.length) return;
    setCurrentIndex(idx);
    const qId = examQuestions[idx]?.id;
    if (qId && !visitedIds.includes(qId)) {
      setVisitedIds((prev) => [...prev, qId]);
    }
  };

  const selectOption = (qId: number, opt: string) => {
    setAnswers((prev) => ({ ...prev, [String(qId)]: opt }));
  };

  const clearOption = (qId: number) => {
    setAnswers((prev) => {
      const next = { ...prev };
      delete next[String(qId)];
      return next;
    });
  };

  const toggleReviewAndNext = (qId: number) => {
    setMarkedForReview((prev) => (prev.includes(qId) ? prev : [...prev, qId]));
    if (currentIndex < examQuestions.length - 1) goToQuestion(currentIndex + 1);
  };

  const cardCls = theme === "dark" ? "bg-card border-border" : "bg-white border-gray-200";

  // ─── ACTIVE EXAM MODE (NEET / JEE INTERFACE) ──────────────────────────────
  if (activeExam && examQuestions.length > 0) {
    const currentQ = examQuestions[currentIndex];
    const currentAns = answers[String(currentQ.id)] || "";
    const answeredCount = Object.keys(answers).length;

    return (
      <div className="space-y-4 select-none">
        {/* Exam Top Header */}
        <Card className={cardCls}>
          <CardContent className="p-3 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="min-w-0">
              <h2 className="font-bold text-base sm:text-lg truncate">{activeExam.title}</h2>
              <p className="text-xs text-muted-foreground">
                {activeExam.subject_name} · +{activeExam.marks_per_question} / -{activeExam.negative_marks} marking
              </p>
            </div>
            <div className="flex items-center justify-between sm:justify-end gap-2 sm:gap-3 flex-wrap">
              {activeExam.enable_monitoring && (
                <>
                  <video ref={videoRef} muted playsInline className="w-10 h-8 rounded object-cover border border-border bg-black" />
                  <Badge variant={cameraWarnings > 0 || !cameraActive ? "destructive" : "secondary"} className="gap-1 text-xs">
                    <Camera className="w-3 h-3" />
                    Cam: {cameraWarnings}/{activeExam.max_tab_switches} · {proctorStatus}
                  </Badge>
                  {!cameraActive && (
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-6 px-2 text-[11px] border-red-500/60 text-red-600"
                      onClick={requestPrecheckPermissions}
                    >
                      Enable Cam/Mic
                    </Button>
                  )}
                  <Badge variant={micWarnings > 0 || micLevel >= 25 ? "destructive" : "secondary"} className="gap-1 text-xs font-mono">
                    <Mic className="w-3 h-3" />
                    Mic: {micWarnings}/{activeExam.max_tab_switches} ({micActive ? `${micLevel}%` : "Off"})
                  </Badge>
                  <Badge variant={tabWarnings > 0 ? "destructive" : "secondary"} className="gap-1 text-xs">
                    <ShieldAlert className="w-3.5 h-3.5" />
                    Tab: {tabWarnings}/{activeExam.max_tab_switches}
                  </Badge>
                </>
              )}
              <Badge variant={remainingSeconds < 120 ? "destructive" : "default"} className="text-xs sm:text-sm px-2.5 sm:px-3 py-1 gap-1.5 font-mono">
                <Clock className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                {formatTimer(remainingSeconds)}
              </Badge>
              <Button variant="destructive" size="sm" onClick={() => setConfirmSubmitOpen(true)}>
                Submit Test
              </Button>
            </div>
          </CardContent>
        </Card>

        {activeExam.enable_monitoring && activeExam.require_fullscreen && !isFullscreen && (
          <div className="rounded-lg border border-red-500 bg-red-500/10 p-3 flex flex-wrap items-center justify-between gap-2 text-xs text-red-600 dark:text-red-400">
            <span className="font-medium flex items-center gap-1.5">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              Fullscreen mode is required for this exam. Exiting fullscreen is logged as a violation.
            </span>
            <Button
              size="sm"
              variant="destructive"
              className="h-7 text-xs gap-1"
              onClick={() => document.documentElement.requestFullscreen?.().catch(() => {})}
            >
              <Maximize2 className="w-3 h-3" /> Return to Fullscreen
            </Button>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-4 gap-4">
          {/* Question Card */}
          <Card className={`lg:col-span-3 ${cardCls}`}>
            <CardHeader className="border-b p-4 sm:p-5 pb-3 flex flex-row items-center justify-between gap-2">
              <CardTitle className="text-sm sm:text-base">Question {currentIndex + 1} of {examQuestions.length}</CardTitle>
              {markedForReview.includes(currentQ.id) && <Badge variant="secondary">Marked for Review</Badge>}
            </CardHeader>
            <CardContent className="p-4 sm:p-5 space-y-4 sm:space-y-5">
              <p className="text-sm sm:text-base font-medium leading-relaxed whitespace-pre-wrap">{currentQ.question_text}</p>

              <div className="space-y-2.5">
                {(["A", "B", "C", "D"] as const).map((opt) => {
                  const text = currentQ[`option_${opt.toLowerCase()}`];
                  const selected = currentAns === opt;
                  return (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => selectOption(currentQ.id, opt)}
                      className={`w-full text-left p-3 sm:p-3.5 rounded-xl border-2 transition-all flex items-center gap-3 ${
                        selected
                          ? "border-primary bg-primary/10 font-medium"
                          : "border-border hover:border-primary/40"
                      }`}
                    >
                      <span className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
                        selected ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"
                      }`}>
                        {opt}
                      </span>
                      <span className="text-xs sm:text-sm break-words">{text}</span>
                    </button>
                  );
                })}
              </div>
            </CardContent>
            <CardFooter className="border-t p-3 sm:p-4 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2">
              <div className="grid grid-cols-2 sm:flex gap-2">
                <Button variant="outline" size="sm" disabled={currentIndex === 0} onClick={() => goToQuestion(currentIndex - 1)}>
                  <ChevronLeft className="w-4 h-4 mr-1" /> Previous
                </Button>
                <Button variant="outline" size="sm" onClick={() => clearOption(currentQ.id)} disabled={!currentAns}>
                  Clear
                </Button>
              </div>
              <div className="grid grid-cols-2 sm:flex gap-2">
                <Button variant="secondary" size="sm" onClick={() => toggleReviewAndNext(currentQ.id)}>
                  <Flag className="w-3.5 h-3.5 mr-1" /> Review
                </Button>
                <Button
                  size="sm"
                  onClick={() => {
                    if (currentIndex < examQuestions.length - 1) goToQuestion(currentIndex + 1);
                    else setConfirmSubmitOpen(true);
                  }}
                >
                  {currentIndex < examQuestions.length - 1 ? "Save & Next" : "Finish & Submit"}
                </Button>
              </div>
            </CardFooter>
          </Card>

          {/* NEET/JEE Question Palette */}
          <Card className={cardCls}>
            <CardHeader className="pb-3 border-b">
              <CardTitle className="text-sm">Question Palette</CardTitle>
              <CardDescription className="text-xs">{answeredCount} of {examQuestions.length} answered</CardDescription>
            </CardHeader>
            <CardContent className="p-4 space-y-4">
              <div className="grid grid-cols-5 sm:grid-cols-8 lg:grid-cols-5 gap-2">
                {examQuestions.map((q, idx) => {
                  const isAnswered = Boolean(answers[String(q.id)]);
                  const isReview = markedForReview.includes(q.id);
                  const isVisited = visitedIds.includes(q.id);
                  const isCurrent = idx === currentIndex;

                  let cls = "bg-muted text-muted-foreground";
                  if (isReview) cls = "bg-purple-600 text-white";
                  else if (isAnswered) cls = "bg-emerald-600 text-white";
                  else if (isVisited) cls = "bg-red-500 text-white";

                  return (
                    <button
                      key={q.id}
                      type="button"
                      onClick={() => goToQuestion(idx)}
                      className={`h-9 rounded-lg text-xs font-bold transition-all ${cls} ${isCurrent ? "ring-2 ring-primary ring-offset-2" : ""}`}
                    >
                      {idx + 1}
                    </button>
                  );
                })}
              </div>
              <div className="grid grid-cols-2 gap-2 text-[11px] text-muted-foreground pt-2 border-t">
                <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded bg-emerald-600 inline-block" /> Answered</span>
                <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded bg-purple-600 inline-block" /> Review</span>
                <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded bg-red-500 inline-block" /> Not Answered</span>
                <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded bg-muted inline-block" /> Not Visited</span>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Submit Confirmation Dialog */}
        <Dialog open={confirmSubmitOpen} onOpenChange={setConfirmSubmitOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Submit Examination?</DialogTitle>
              <DialogDescription>
                You have answered <b>{answeredCount}</b> out of <b>{examQuestions.length}</b> questions. Once submitted, answers cannot be changed.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button variant="outline" onClick={() => setConfirmSubmitOpen(false)}>Continue Test</Button>
              <Button disabled={submitting} onClick={() => finishExam()}>
                {submitting && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                Confirm Submit
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    );
  }

  // ─── TEST LIST VIEW ───────────────────────────────────────────────────────
  return (
    <div className="space-y-6 w-full">
      <div>
        <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
          <ClipboardCheck className="w-6 h-6 text-primary" />
          MCQ &amp; Competitive Tests
        </h1>
        <p className="text-sm text-muted-foreground mt-1">
          Attempt scheduled NEET/JEE-style MCQ exams for your {semTerm.toLowerCase()} and review your results.
        </p>
      </div>

      {loading ? (
        <SkeletonList items={4} />
      ) : tests.length === 0 ? (
        <Card className={cardCls}>
          <CardContent className="p-12 text-center text-muted-foreground">
            <ClipboardCheck className="w-10 h-10 mx-auto mb-3 opacity-30" />
            <p className="font-medium">No MCQ tests scheduled yet</p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {tests.map((t) => {
            const att = t.my_attempt;
            const isSubmitted = att && (att.status === "submitted" || att.status === "auto_submitted");
            const startMs = t.start_time ? new Date(t.start_time).getTime() : null;
            const endMs = t.end_time ? new Date(t.end_time).getTime() : null;
            const notStartedYet = startMs !== null && nowMs < startMs;
            const windowEnded = endMs !== null && nowMs > endMs;
            const startsInSec = notStartedYet && startMs ? Math.max(0, Math.floor((startMs - nowMs) / 1000)) : 0;
            const endsInSec = !notStartedYet && endMs && nowMs <= endMs ? Math.max(0, Math.floor((endMs - nowMs) / 1000)) : 0;

            return (
              <Card key={t.id} className={cardCls}>
                <CardHeader className="pb-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <CardTitle className="text-base truncate">{t.title}</CardTitle>
                      <CardDescription>{t.subject_name} ({t.subject_code})</CardDescription>
                    </div>
                    <Badge variant="outline" className="uppercase shrink-0">{t.exam_pattern}</Badge>
                  </div>
                </CardHeader>
                <CardContent className="space-y-2 text-xs">
                  <div className="flex flex-wrap gap-2">
                    <Badge variant="secondary">{t.total_questions} Questions</Badge>
                    <Badge variant="secondary">{t.duration_minutes} Mins</Badge>
                    <Badge variant="secondary">+{t.marks_per_question} / -{t.negative_marks}</Badge>
                    {t.enable_monitoring && (
                      <Badge variant="outline" className="gap-1">
                        <ShieldAlert className="w-3 h-3 text-primary" /> Proctored
                      </Badge>
                    )}
                  </div>
                  {!isSubmitted && notStartedYet && (
                    <div className="pt-1 flex items-center gap-1.5 text-amber-600 dark:text-amber-400 font-medium font-mono">
                      <Clock className="w-3.5 h-3.5 shrink-0" />
                      Starts in {formatTimer(startsInSec)}
                    </div>
                  )}
                  {!isSubmitted && !notStartedYet && endsInSec > 0 && (
                    <div className="pt-1 flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400 font-medium font-mono">
                      <Clock className="w-3.5 h-3.5 shrink-0" />
                      Closes in {formatTimer(endsInSec)}
                    </div>
                  )}
                  {isSubmitted && att.net_score !== null && (
                    <div className="pt-2 text-sm font-semibold text-primary">
                      Your Score: {att.net_score} / {att.max_score} ({att.percentage}%)
                    </div>
                  )}
                </CardContent>
                <CardFooter className="border-t pt-3 flex flex-wrap items-center justify-end gap-2">
                  {isSubmitted ? (
                    <>
                      {att?.taken_after_window && (
                        <Badge variant="outline" className="border-amber-500/60 bg-amber-500/10 text-amber-700 dark:text-amber-300 text-[11px]">
                          After Window
                        </Badge>
                      )}
                      <Button size="sm" variant="outline" onClick={() => handleOpenResult(t.id)}>
                        <Eye className="w-4 h-4 mr-1" /> View Scorecard
                      </Button>
                    </>
                  ) : notStartedYet ? (
                    <Button size="sm" variant="outline" disabled>
                      <Clock className="w-4 h-4 mr-1" /> Not Started
                    </Button>
                  ) : windowEnded || t.status !== "published" ? (
                    <>
                      <Badge variant="outline" className="border-amber-500/60 bg-amber-500/10 text-amber-700 dark:text-amber-300 text-[11px]">
                        {windowEnded ? "Window Ended" : "Closed"}
                      </Badge>
                      <Button size="sm" variant="secondary" onClick={() => setIntroTest(t)}>
                        <Play className="w-4 h-4 mr-1" /> {att?.status === "in_progress" ? "Resume Practice" : "Practice / Take Late"}
                      </Button>
                    </>
                  ) : (
                    <Button size="sm" onClick={() => setIntroTest(t)}>
                      <Play className="w-4 h-4 mr-1" /> {att?.status === "in_progress" ? "Resume Test" : "Start Test"}
                    </Button>
                  )}
                </CardFooter>
              </Card>
            );
          })}
        </div>
      )}

      {pagination && pagination.total_pages > 1 && (
        <div className="flex items-center justify-between pt-2">
          <span className="text-xs text-muted-foreground">Page {pagination.page} of {pagination.total_pages}</span>
          <div className="flex gap-2">
            <Button size="sm" variant="outline" disabled={!pagination.has_previous} onClick={() => setPage((p) => p - 1)}>Prev</Button>
            <Button size="sm" variant="outline" disabled={!pagination.has_next} onClick={() => setPage((p) => p + 1)}>Next</Button>
          </div>
        </div>
      )}

      {/* Pre-Exam Instructions & Consent Modal */}
      <Dialog open={!!introTest} onOpenChange={(o) => !o && closeIntroDialog()}>
        <DialogContent className="w-[95vw] sm:max-w-lg rounded-xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{introTest?.title}</DialogTitle>
            <DialogDescription>Please review the exam rules, grant permissions, and confirm consent before starting.</DialogDescription>
          </DialogHeader>
          {introTest && (
            <div className="space-y-3 text-sm">
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="rounded-lg border p-2.5">Questions: <b>{introTest.total_questions}</b></div>
                <div className="rounded-lg border p-2.5">Duration: <b>{introTest.duration_minutes} mins</b></div>
                <div className="rounded-lg border p-2.5 text-emerald-600">Correct: <b>+{introTest.marks_per_question}</b></div>
                <div className="rounded-lg border p-2.5 text-red-500">Wrong: <b>-{introTest.negative_marks}</b></div>
              </div>
              {introTest.enable_monitoring && (
                <div className="space-y-3">
                  <div className="rounded-lg border border-amber-300 bg-amber-500/10 p-3 text-xs space-y-1.5">
                    <div className="font-semibold flex items-center gap-1.5 text-amber-700 dark:text-amber-400">
                      <AlertTriangle className="w-4 h-4" /> Strict Proctoring Rules
                    </div>
                    <ul className="list-disc pl-4 space-y-0.5 text-muted-foreground">
                      <li>Live <b>Camera</b> (face presence &amp; face turning) and <b>Microphone</b> noise threshold are monitored.</li>
                      <li><b>Fullscreen</b> is required and <b>Tab switches / Window focus loss</b> are logged.</li>
                      <li>Maximum <b>{introTest.max_tab_switches}</b> warnings allowed before auto-submission.</li>
                    </ul>
                  </div>

                  <div className="rounded-lg border p-3 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold flex items-center gap-1.5">
                        <Camera className="w-4 h-4 text-primary" />
                        Camera &amp; Microphone Verification
                      </span>
                      {precheckReady ? (
                        <Badge className="bg-emerald-600 hover:bg-emerald-600 text-white text-[11px] gap-1">
                          <CheckCircle2 className="w-3 h-3" /> Ready
                        </Badge>
                      ) : (
                        <Button
                          type="button"
                          size="sm"
                          variant="default"
                          className="h-7 text-xs"
                          disabled={precheckLoading}
                          onClick={requestPrecheckPermissions}
                        >
                          {precheckLoading && <Loader2 className="w-3 h-3 mr-1.5 animate-spin" />}
                          {precheckError ? "Retry Permissions" : "Allow Camera & Mic"}
                        </Button>
                      )}
                    </div>

                    <video
                      ref={precheckVideoRef}
                      muted
                      playsInline
                      className={`w-full h-36 rounded-md object-cover bg-black border ${precheckReady ? "block" : "hidden"}`}
                    />

                    {precheckError && (
                      <p className="text-xs text-red-500 leading-snug">{precheckError}</p>
                    )}
                  </div>

                  <label className="flex items-start gap-2.5 rounded-lg border p-3 cursor-pointer text-xs select-none">
                    <input
                      type="checkbox"
                      className="mt-0.5 h-4 w-4 accent-primary"
                      checked={proctorConsent}
                      onChange={(e) => setProctorConsent(e.target.checked)}
                    />
                    <span>
                      I consent to live camera, microphone, fullscreen, and tab-switch proctoring during this exam, and understand violations will be logged in my scorecard.
                    </span>
                  </label>
                </div>
              )}
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={closeIntroDialog}>Cancel</Button>
            <Button
              disabled={starting || (Boolean(introTest?.enable_monitoring) && (!precheckReady || !proctorConsent))}
              onClick={() => introTest && handleStartExam(introTest)}
            >
              {starting && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
              Begin Test Now
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Result Scorecard Dialog */}
      <Dialog open={resultOpen} onOpenChange={setResultOpen}>
        <DialogContent className="w-[95vw] max-w-3xl max-h-[85vh] overflow-y-auto rounded-xl">
          <DialogHeader>
            <DialogTitle className="flex flex-wrap items-center gap-2">
              <Award className="w-5 h-5 text-primary" /> Your Scorecard
              {resultData?.result?.taken_after_window && (
                <Badge variant="outline" className="border-amber-500/60 bg-amber-500/10 text-amber-700 dark:text-amber-300 text-[11px]">
                  Taken After Window
                </Badge>
              )}
            </DialogTitle>
            <DialogDescription>{resultData?.test?.title}</DialogDescription>
          </DialogHeader>
          {resultLoading ? (
            <SkeletonList items={4} />
          ) : resultData?.result ? (
            <div className="space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                <div className="rounded-lg border p-3 text-center">
                  <div className="text-xs text-muted-foreground">Net Score</div>
                  <div className="text-lg font-bold text-primary">{resultData.result.net_score} / {resultData.result.max_score}</div>
                </div>
                <div className="rounded-lg border p-3 text-center">
                  <div className="text-xs text-muted-foreground">Correct</div>
                  <div className="text-lg font-bold text-emerald-600">{resultData.result.correct_count}</div>
                </div>
                <div className="rounded-lg border p-3 text-center">
                  <div className="text-xs text-muted-foreground">Wrong</div>
                  <div className="text-lg font-bold text-red-500">{resultData.result.wrong_count}</div>
                </div>
                <div className="rounded-lg border p-3 text-center">
                  <div className="text-xs text-muted-foreground">Not Marked</div>
                  <div className="text-lg font-bold text-amber-600 dark:text-amber-400">{resultData.result.unattempted_count ?? 0}</div>
                </div>
                <div className="rounded-lg border p-3 text-center col-span-2 sm:col-span-1">
                  <div className="text-xs text-muted-foreground">Negative Deducted</div>
                  <div className="text-lg font-bold text-red-500">-{resultData.result.negative_marks_deducted}</div>
                </div>
              </div>

              <MCQMonitoringLogs
                logs={resultData.result.violation_logs}
                tabSwitchCount={resultData.result.tab_switch_count}
                fullscreenExitCount={resultData.result.fullscreen_exit_count}
              />

              {resultData.questions?.length > 0 && (
                <MCQQuestionBreakdown questions={resultData.questions} />
              )}
            </div>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default StudentMCQTests;
