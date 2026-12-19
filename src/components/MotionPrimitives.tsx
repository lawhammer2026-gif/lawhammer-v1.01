import React, { useEffect, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { Pause, Play } from 'lucide-react';
import { usePlatform } from '../context/PlatformContext';

gsap.registerPlugin(ScrollTrigger);

export const ArchitecturalReveal: React.FC<{
  children: React.ReactNode;
  delay?: number;
  className?: string;
}> = ({ children, delay = 0, className = '' }) => {
  const prefersReduced = useReducedMotion();
  if (prefersReduced) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 18 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.12 }}
      transition={{ duration: 0.65, delay, ease: [0.16, 1, 0.3, 1] }}
      className={className}
    >
      {children}
    </motion.div>
  );
};

export const PageTransition: React.FC<{
  routeKey: string;
  children: React.ReactNode;
}> = ({ routeKey, children }) => {
  const prefersReduced = useReducedMotion();
  if (prefersReduced) {
    return <div>{children}</div>;
  }

  return (
    <motion.div
      key={routeKey}
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
    >
      {children}
    </motion.div>
  );
};

export const InteractiveCard: React.FC<{
  children: React.ReactNode;
  className?: string;
}> = ({ children, className = '' }) => {
  const prefersReduced = useReducedMotion();
  if (prefersReduced) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      whileHover={{ y: -3 }}
      transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
      className={className}
    >
      {children}
    </motion.div>
  );
};

export const ScrollDrivenHeroMedia: React.FC<{
  imageUrl: string;
  videoUrl?: string;
  mobileVideoUrl?: string;
  posterUrl?: string;
  alt: string;
}> = ({ imageUrl, videoUrl, mobileVideoUrl, posterUrl, alt }) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const mediaRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const [imgError, setImgError] = useState(false);
  const [videoError, setVideoError] = useState(false);
  const [isMobileViewport, setIsMobileViewport] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 768 : false
  );
  const [prefersReduced, setPrefersReduced] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.matchMedia('(prefers-reduced-motion: reduce)').matches : false
  );
  const { locale } = usePlatform();
  const isEn = locale === 'en';
  const [isPaused, setIsPaused] = useState(false);

  useEffect(() => {
    const mqViewport = window.matchMedia('(max-width: 767px)');
    const mqMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const updateViewport = () => setIsMobileViewport(mqViewport.matches);
    const updateMotion = () => setPrefersReduced(mqMotion.matches);
    updateViewport();
    updateMotion();
    mqViewport.addEventListener('change', updateViewport);
    mqMotion.addEventListener('change', updateMotion);
    return () => {
      mqViewport.removeEventListener('change', updateViewport);
      mqMotion.removeEventListener('change', updateMotion);
    };
  }, []);

  const activeVideoSrc =
    isMobileViewport && mobileVideoUrl ? mobileVideoUrl : videoUrl || mobileVideoUrl || '';

  useEffect(() => {
    setVideoError(false);
  }, [activeVideoSrc]);

  useEffect(() => {
    if (prefersReduced || !containerRef.current || !mediaRef.current) return;

    const ctx = gsap.context(() => {
      gsap.fromTo(
        mediaRef.current,
        { scale: 1.03, y: 0 },
        {
          scale: 1.1,
          y: 28,
          ease: 'none',
          scrollTrigger: {
            trigger: containerRef.current,
            start: 'top top',
            end: 'bottom top',
            scrub: true,
          },
        }
      );
    }, containerRef);

    return () => ctx.revert();
  }, [activeVideoSrc, prefersReduced]);

  const toggleVideoPlayback = () => {
    const el = videoRef.current;
    if (!el) return;
    if (el.paused) {
      void el.play().catch(() => {});
      setIsPaused(false);
    } else {
      el.pause();
      setIsPaused(true);
    }
  };

  const showVideo = Boolean(activeVideoSrc) && !videoError && !prefersReduced;
  const fallbackPoster = posterUrl || imageUrl;

  return (
    <div ref={containerRef} className="absolute inset-0 overflow-hidden bg-[#111318]">
      <div ref={mediaRef} className="h-full w-full will-change-transform">
        {showVideo ? (
          <video
            key={activeVideoSrc}
            ref={videoRef}
            className="h-full w-full object-cover opacity-65"
            poster={fallbackPoster}
            muted
            playsInline
            preload="auto"
            autoPlay
            loop
            onError={() => setVideoError(true)}
            aria-label={alt}
          >
            <source
              src={activeVideoSrc}
              type={activeVideoSrc.endsWith('.webm') ? 'video/webm' : 'video/mp4'}
            />
          </video>
        ) : !imgError && fallbackPoster ? (
          <img
            src={fallbackPoster}
            alt={alt}
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            className="h-full w-full object-cover opacity-55"
          />
        ) : (
          <div className="h-full w-full bg-gradient-to-br from-[#111318] via-[#1C2029] to-[#111318]" />
        )}
      </div>

      {/* Measured contrast scrim for guaranteed >= 4.5:1 text legibility */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#111318] via-[#111318]/65 to-[#111318]/50"
      />
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 ${
          isEn
            ? 'bg-gradient-to-r from-[#111318]/85 via-[#111318]/25 to-[#111318]/45'
            : 'bg-gradient-to-l from-[#111318]/85 via-[#111318]/25 to-[#111318]/45'
        }`}
      />

      {showVideo && (
        <button
          type="button"
          onClick={toggleVideoPlayback}
          aria-label={
            isPaused
              ? isEn
                ? 'Play background video'
                : 'تشغيل الفيديو الخلفي'
              : isEn
              ? 'Pause background video'
              : 'إيقاف الفيديو الخلفي مؤقتاً'
          }
          className={`hidden md:inline-flex absolute bottom-5 ${
            isEn ? 'right-5' : 'left-5'
          } z-20 items-center gap-1.5 rounded-lg border border-white/15 bg-[#111318]/75 px-3 py-2 text-[11px] font-medium text-[#E8E6E1] backdrop-blur-md transition-colors hover:border-[#B89A62]/60 hover:text-[#B89A62] min-h-[38px] cursor-pointer`}
        >
          {isPaused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
          <span>
            {isPaused ? (isEn ? 'Play Video' : 'تشغيل الخلفية') : isEn ? 'Pause' : 'إيقاف مؤقت'}
          </span>
        </button>
      )}
    </div>
  );
};
