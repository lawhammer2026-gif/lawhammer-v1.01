import React, { useEffect, useRef, useState } from 'react';

export const CustomHammerCursor: React.FC = () => {
  const [enabled, setEnabled] = useState(false);
  const [visible, setVisible] = useState(false);
  const [hoverInteractive, setHoverInteractive] = useState(false);
  const [striking, setStriking] = useState(false);
  const cursorRef = useRef<HTMLDivElement>(null);
  const ringRef = useRef<HTMLDivElement>(null);
  const rafRef = useRef<number>(0);
  const targetPos = useRef({ x: -100, y: -100 });
  const currentPos = useRef({ x: -100, y: -100 });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const finePointer = window.matchMedia('(pointer: fine) and (hover: hover)');
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

    const evaluate = () => {
      const active = finePointer.matches && !reducedMotion.matches && window.innerWidth >= 1024;
      setEnabled(active);
      if (active) {
        document.documentElement.classList.add('lh-custom-cursor-active');
      } else {
        document.documentElement.classList.remove('lh-custom-cursor-active');
      }
    };

    evaluate();
    finePointer.addEventListener('change', evaluate);
    reducedMotion.addEventListener('change', evaluate);
    window.addEventListener('resize', evaluate);

    return () => {
      document.documentElement.classList.remove('lh-custom-cursor-active');
      finePointer.removeEventListener('change', evaluate);
      reducedMotion.removeEventListener('change', evaluate);
      window.removeEventListener('resize', evaluate);
    };
  }, []);

  useEffect(() => {
    if (!enabled) return;

    const handleMove = (e: MouseEvent) => {
      targetPos.current = { x: e.clientX, y: e.clientY };
      if (!visible) setVisible(true);

      const target = e.target as HTMLElement | null;
      const isInteractive = Boolean(
        target?.closest('a, button, [role="button"], input, select, textarea, label, [data-interactive="true"]')
      );
      setHoverInteractive(isInteractive);
    };

    const handleDown = () => setStriking(true);
    const handleUp = () => setStriking(false);
    const handleLeave = () => setVisible(false);
    const handleTouchStart = () => {
      document.documentElement.classList.remove('lh-custom-cursor-active');
      setEnabled(false);
    };

    const loop = () => {
      currentPos.current.x += (targetPos.current.x - currentPos.current.x) * 0.35;
      currentPos.current.y += (targetPos.current.y - currentPos.current.y) * 0.35;

      if (cursorRef.current) {
        cursorRef.current.style.transform = `translate3d(${targetPos.current.x}px, ${targetPos.current.y}px, 0)`;
      }
      if (ringRef.current) {
        ringRef.current.style.transform = `translate3d(${currentPos.current.x}px, ${currentPos.current.y}px, 0)`;
      }
      rafRef.current = window.requestAnimationFrame(loop);
    };

    window.addEventListener('mousemove', handleMove, { passive: true });
    window.addEventListener('mousedown', handleDown, { passive: true });
    window.addEventListener('mouseup', handleUp, { passive: true });
    document.addEventListener('mouseleave', handleLeave);
    window.addEventListener('touchstart', handleTouchStart, { passive: true, once: true });
    rafRef.current = window.requestAnimationFrame(loop);

    return () => {
      window.removeEventListener('mousemove', handleMove);
      window.removeEventListener('mousedown', handleDown);
      window.removeEventListener('mouseup', handleUp);
      document.removeEventListener('mouseleave', handleLeave);
      window.removeEventListener('touchstart', handleTouchStart);
      if (rafRef.current) window.cancelAnimationFrame(rafRef.current);
    };
  }, [enabled, visible]);

  if (!enabled || !visible) return null;

  return (
    <div aria-hidden="true" data-testid="custom-hammer-cursor" className="pointer-events-none fixed inset-0 z-[9999]">
      {/* Trailing architectural gold halo ring */}
      <div
        ref={ringRef}
        className="pointer-events-none fixed top-0 left-0 -ml-5 -mt-5 h-10 w-10 rounded-full border transition-[opacity,border-color,background-color] duration-150"
        style={{
          borderColor: hoverInteractive ? 'rgba(184, 154, 98, 0.9)' : 'rgba(184, 154, 98, 0.42)',
          backgroundColor: hoverInteractive ? 'rgba(184, 154, 98, 0.12)' : 'transparent',
          transform: 'translate3d(-100px, -100px, 0)',
        }}
      />

      {/* Crisp Golden Legal Gavel SVG at hotspot */}
      <div
        ref={cursorRef}
        className="pointer-events-none fixed top-0 left-0 -ml-2 -mt-2"
        style={{ transform: 'translate3d(-100px, -100px, 0)' }}
      >
        <svg
          width="26"
          height="26"
          viewBox="0 0 28 28"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className="drop-shadow-[0_2px_6px_rgba(0,0,0,0.55)] transition-transform duration-150"
          style={{
            transform: striking
              ? 'rotate(-32deg) scale(0.92)'
              : hoverInteractive
              ? 'rotate(-10deg) scale(1.12)'
              : 'rotate(0deg) scale(1)',
          }}
        >
          {/* Gavel Head */}
          <rect
            x="4"
            y="4.5"
            width="12"
            height="5.2"
            rx="1.5"
            transform="rotate(-35 4 4.5)"
            fill="#B89A62"
            stroke="#111318"
            strokeWidth="1.2"
          />
          {/* Gavel Handle */}
          <path
            d="M11 10.5L22.5 22"
            stroke="#B89A62"
            strokeWidth="2.8"
            strokeLinecap="round"
          />
          <path
            d="M11 10.5L22.5 22"
            stroke="#F7F5F0"
            strokeOpacity="0.45"
            strokeWidth="0.9"
            strokeLinecap="round"
          />
        </svg>
      </div>
    </div>
  );
};
