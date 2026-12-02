import React, { useState, useEffect, useRef } from 'react';
import { X, Zap, Wrench, ArrowRight } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useInAppPopups } from '../../hooks/useInAppPopups';
import { API_BASE_URL } from '../../utils/config';

const resolveMediaUrl = (url?: string | null): string | null => {
  if (!url) return null;
  if (url.startsWith('http://') || url.startsWith('https://') || url.startsWith('blob:') || url.startsWith('data:')) {
    return url;
  }
  if (url.startsWith('/')) {
    return `${API_BASE_URL}${url}`;
  }
  return `${API_BASE_URL}/${url}`;
};

export const FeaturePopup: React.FC = () => {
  const { activePopup, dismissPopup } = useInAppPopups();
  const navigate = useNavigate();
  const [isMobile, setIsMobile] = useState(window.innerWidth < 768);
  const [isVisible, setIsVisible] = useState(false);
  const [shouldRender, setShouldRender] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [isOverflowing, setIsOverflowing] = useState(false);
  const msgRef = useRef<HTMLParagraphElement | null>(null);
  
  useEffect(() => {
    const handleResize = () => setIsMobile(window.innerWidth < 768);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // Use CSS transitions instead of Framer Motion to prevent lag on low-end devices
  useEffect(() => {
    if (activePopup) {
      setExpanded(false);
      setShouldRender(true);
      // Small delay to allow DOM to render before adding the visible class
      const timer = setTimeout(() => setIsVisible(true), 10);
      return () => clearTimeout(timer);
    } else {
      setIsVisible(false);
      const timer = setTimeout(() => setShouldRender(false), 300); // match transition duration
      return () => clearTimeout(timer);
    }
  }, [activePopup]);

  useEffect(() => {
    if (!shouldRender || !activePopup || expanded) return;
    const el = msgRef.current;
    if (!el) return;
    const checkOverflow = () => {
      setIsOverflowing(el.scrollHeight > el.clientHeight + 2);
    };
    const raf = requestAnimationFrame(checkOverflow);
    window.addEventListener('resize', checkOverflow);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', checkOverflow);
    };
  }, [shouldRender, activePopup, expanded]);

  if (!shouldRender || !activePopup) return null;

  const handleAction = () => {
    const rawTarget = (activePopup.action || "").trim();
    const hasScheme = /^(https?:\/\/|mailto:|tel:)/i.test(rawTarget);
    const isWww = /^www\./i.test(rawTarget);

    if (rawTarget && (hasScheme || isWww)) {
      const fullUrl = isWww ? `https://${rawTarget}` : rawTarget;
      try {
        const parsed = new URL(fullUrl);
        if (parsed.origin === window.location.origin) {
          const inAppPath = `${parsed.pathname}${parsed.search}${parsed.hash}` || "/";
          setIsVisible(false);
          setTimeout(() => {
            dismissPopup();
            navigate(inAppPath);
          }, 300);
          return;
        }
      } catch {
        // Fall through to window.open
      }
      // Open external links synchronously on click so browsers do not block the new tab
      window.open(fullUrl, "_blank", "noopener,noreferrer");
      setIsVisible(false);
      setTimeout(() => dismissPopup(), 300);
      return;
    }

    setIsVisible(false);
    setTimeout(() => {
      dismissPopup();
      if (rawTarget) {
        navigate(rawTarget.startsWith("/") ? rawTarget : `/${rawTarget}`);
      }
    }, 300);
  };

  const handleDismiss = () => {
    setIsVisible(false);
    setTimeout(() => dismissPopup(), 300);
  };

  const getThemeVars = () => {
    switch (activePopup.popup_type) {
      case 'feature': return { isLogo: true, icon: null, gradient: "from-indigo-600 to-purple-600", bg: "bg-indigo-500", glow: "shadow-indigo-500/30" };
      case 'offer': return { isLogo: true, icon: null, gradient: "from-amber-500 to-orange-600", bg: "bg-amber-500", glow: "shadow-amber-500/30" };
      case 'maintenance': return { isLogo: true, icon: null, gradient: "from-red-600 to-rose-600", bg: "bg-red-500", glow: "shadow-red-500/30" };
      case 'update': return { isLogo: true, icon: null, gradient: "from-blue-600 to-cyan-600", bg: "bg-blue-500", glow: "shadow-blue-500/30" };
      default: return { isLogo: true, icon: null, gradient: "from-primary to-primary", bg: "bg-primary", glow: "shadow-primary/30" };
    }
  };

  const themeVars = getThemeVars();

  return (
    <div 
      className={`fixed inset-0 z-[9999] flex items-end sm:items-center justify-center bg-black/60 p-0 sm:p-4 transition-opacity duration-300 ${isVisible ? 'opacity-100' : 'opacity-0'}`}
      onClick={(e) => {
         if (e.target === e.currentTarget) handleDismiss();
      }}
    >
      <div
        className={`relative w-full max-w-lg bg-background shadow-2xl overflow-hidden transition-transform duration-300 ease-out
          ${isMobile 
            ? `rounded-t-[32px] rounded-b-none pb-safe ${isVisible ? 'translate-y-0' : 'translate-y-full'}` 
            : `rounded-3xl border border-white/10 ${isVisible ? 'scale-100 translate-y-0' : 'scale-95 translate-y-8'}`
          }`}
      >
        {/* Close Button */}
        <button
          onClick={handleDismiss}
          className={`absolute top-4 right-4 p-2 rounded-full z-20 transition-all
            ${activePopup.image 
              ? 'bg-black/40 hover:bg-black/60 text-white' 
              : 'bg-gray-100 hover:bg-gray-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-foreground'
            }`}
        >
          <X className="w-5 h-5" />
        </button>

        {/* Image Header - Supports both wide banners and full flyers without forced cropping */}
        {activePopup.image && (
          <div className="relative w-full max-h-[300px] sm:max-h-[380px] bg-muted/60 overflow-hidden flex items-center justify-center">
            {/* Ambient blurred backdrop for letterboxed / vertical flyers */}
            <img
              src={resolveMediaUrl(activePopup.image) || activePopup.image}
              alt=""
              aria-hidden="true"
              className="absolute inset-0 w-full h-full object-cover blur-xl opacity-35 scale-125 select-none pointer-events-none"
            />
            {/* Full unclipped image */}
            <img
              src={resolveMediaUrl(activePopup.image) || activePopup.image}
              alt={activePopup.title}
              className="relative z-10 w-full max-h-[300px] sm:max-h-[380px] object-contain transition-transform duration-500 hover:scale-[1.02]"
            />
          </div>
        )}

        {/* Content */}
        <div className={`p-6 sm:p-8 ${!activePopup.image ? 'pt-10' : ''}`}>
          
          {/* Dynamic Icon / Logo */}
          <div className="flex items-center gap-4 mb-4">
            {themeVars.isLogo ? (
              <img src="/applogo.png" alt="Logo" className="w-12 h-12 object-contain" />
            ) : (
              <div className={`p-3 rounded-2xl bg-gradient-to-br ${themeVars.gradient} shadow-lg ${themeVars.glow}`}>
                {themeVars.icon}
              </div>
            )}
            <h2 className="text-2xl sm:text-3xl font-extrabold text-foreground tracking-tight leading-tight">
              {activePopup.title}
            </h2>
          </div>
          
          {(() => {
            const msg = activePopup.message || "";
            const isLongMessage = isOverflowing || msg.length > 120 || msg.split("\n").length > 3;
            return (
              <div className="mb-8">
                <div className={expanded ? "max-h-[38vh] overflow-y-auto pr-1" : ""}>
                  <p
                    ref={msgRef}
                    className={`text-muted-foreground text-base sm:text-lg leading-relaxed whitespace-pre-line break-words ${!expanded ? "line-clamp-4" : ""}`}
                  >
                    {msg}
                  </p>
                </div>
                {isLongMessage && (
                  <button
                    type="button"
                    onClick={() => setExpanded((prev) => !prev)}
                    className="mt-2 text-sm font-semibold text-primary hover:underline focus:outline-none"
                  >
                    {expanded ? "Show less" : "Show more"}
                  </button>
                )}
              </div>
            );
          })()}

          {/* Actions */}
          <div className="flex flex-col sm:flex-row items-center gap-3 w-full">
            {activePopup.button_text && (
              <button
                onClick={handleAction}
                className={`w-full sm:flex-1 py-3.5 px-6 bg-gradient-to-r ${themeVars.gradient} hover:opacity-90 text-white font-bold text-base rounded-2xl transition-all shadow-lg ${themeVars.glow} flex items-center justify-center gap-2 transform active:scale-[0.98]`}
              >
                {activePopup.button_text}
              </button>
            )}
            {(!activePopup.button_text || activePopup.popup_type === 'maintenance') && (
              <button
                onClick={handleDismiss}
                className="w-full sm:flex-1 py-3.5 px-6 bg-gray-100 hover:bg-gray-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-foreground font-semibold text-base rounded-2xl transition-all flex items-center justify-center transform active:scale-[0.98]"
              >
                Close
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
