'use client';

import {
  createContext,
  useContext,
  useState,
  useRef,
  useEffect,
  useCallback,
  ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { gsap, useGSAP, prefersReducedMotion } from '@/lib/gsap';
import styles from './MediaViewer.module.css';

/* ─────────────────────────── Types ─────────────────────────── */

export interface MediaItem {
  kind: 'single' | 'compare';
  color: string;
  /** single */
  label?: string;
  src?: string;
  /** compare */
  beforeLabel?: string;
  afterLabel?: string;
  beforeSrc?: string;
  afterSrc?: string;
  /** compare slider handle theming (per product) */
  handleColor?: string;
  handleIconColor?: string;
}

interface MediaCtx {
  items: MediaItem[];
  open: (index: number, originRect?: DOMRect) => void;
  getPos: (index: number) => number;
  setPos: (index: number, pos: number) => void;
}

const Ctx = createContext<MediaCtx | null>(null);

export function useMedia() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('Media components must be used within <MediaProvider>');
  return ctx;
}

/* ─────────────────── Comparison slider (shared) ─────────────────── */

export function CompareView({
  item,
  pos,
  onPos,
  onSurfaceClick,
}: {
  item: MediaItem;
  pos: number;
  onPos: (p: number) => void;
  /** Клик по самому фото (не по ручке и не перетаскивание) — напр. открыть фулскрин */
  onSurfaceClick?: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const gesture = useRef<{
    id: number;
    x: number;
    y: number;
    startPos: number;
    width: number;
    mode: 'pending' | 'drag' | 'scroll';
  } | null>(null);
  const suppressClick = useRef(false);
  const [beforeFail, setBeforeFail] = useState(false);
  const [afterFail, setAfterFail] = useState(false);

  const startGesture = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!e.isPrimary || e.button !== 0 || gesture.current) return;
    const width = e.currentTarget.getBoundingClientRect().width;
    if (!width) return;
    const onHandle = (e.target as Element).closest(`.${styles.compareHandle}`) !== null;
    suppressClick.current = onHandle;
    gesture.current = {
      id: e.pointerId, x: e.clientX, y: e.clientY,
      startPos: pos, width, mode: 'pending',
    };
    // Capture keeps the gesture active even when the finger leaves the image.
    // No preventDefault: native vertical scrolling and pinch zoom remain available.
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const moveGesture = (e: React.PointerEvent<HTMLDivElement>) => {
    const g = gesture.current;
    if (!g || g.id !== e.pointerId || g.mode === 'scroll') return;
    const dx = e.clientX - g.x;
    const dy = e.clientY - g.y;
    if (g.mode === 'pending') {
      // A small dead zone separates a tap from an intentional swipe.
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 6) return;
      suppressClick.current = true;
      if (Math.abs(dy) > Math.abs(dx)) {
        g.mode = 'scroll';
        return;
      }
      g.mode = 'drag';
    }
    // Relative motion avoids jumping when grabbing anywhere on the image.
    onPos(Math.max(0, Math.min(100, g.startPos + dx / g.width * 100)));
  };

  const finishGesture = (e: React.PointerEvent<HTMLDivElement>) => {
    if (gesture.current?.id !== e.pointerId) return;
    if (e.type !== 'pointerup') suppressClick.current = true;
    gesture.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  const handleSurfaceClick = (e: React.MouseEvent) => {
    if (suppressClick.current) {
      suppressClick.current = false;
      e.stopPropagation();
      return;
    }
    if ((e.target as Element).closest(`.${styles.compareHandle}`)) return;
    onSurfaceClick?.();
  };


  return (
    <div
      ref={ref}
      className={styles.compareInner}
      onPointerDown={startGesture}
      onPointerMove={moveGesture}
      onPointerUp={finishGesture}
      onPointerCancel={finishGesture}
      onLostPointerCapture={finishGesture}
      onClick={handleSurfaceClick}
      style={onSurfaceClick ? { cursor: 'zoom-in' } : undefined}
    >
      {/* After — full background (right side visible) */}
      <div className={styles.compareAfter}>
        {item.afterSrc && !afterFail && (
          <img
            src={item.afterSrc}
            alt={item.afterLabel ?? ''}
            className={styles.compareImg}
            onError={() => setAfterFail(true)}
          />
        )}
      </div>

      {/* Before — clipped to the left of the handle */}
      <div
        className={styles.compareBefore}
        style={{ clipPath: `inset(0 ${100 - pos}% 0 0)` }}
      >
        {item.beforeSrc && !beforeFail && (
          <img
            src={item.beforeSrc}
            alt={item.beforeLabel ?? ''}
            className={styles.compareImg}
            onError={() => setBeforeFail(true)}
          />
        )}
      </div>

      {/* Handle */}
      <div
        className={styles.compareHandle}
        style={{ left: `${pos}%` }}
        role="slider"
        tabIndex={0}
        aria-label="Before / after comparison"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(pos)}
        onKeyDown={(e) => {
          const values: Record<string, number> = {
            ArrowLeft: pos - 5, ArrowRight: pos + 5,
            ArrowDown: pos - 5, ArrowUp: pos + 5, Home: 0, End: 100,
          };
          if (!Object.prototype.hasOwnProperty.call(values, e.key)) return;
          e.preventDefault();
          e.stopPropagation();
          onPos(Math.max(0, Math.min(100, values[e.key])));
        }}
      >
        <div
          className={styles.compareGrip}
          style={item.handleColor ? { background: item.handleColor, color: item.handleIconColor ?? '#fff' } : undefined}
        >
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
            <path d="M6 4L2.5 8L6 12M10 4l3.5 4L10 12" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </div>
      </div>
    </div>
  );
}

/* ─────────────────────── Single image ─────────────────────── */

export function MediaSingle({ index, className }: { index: number; className?: string }) {
  const { items, open } = useMedia();
  const item = items[index];
  const [fail, setFail] = useState(false);

  return (
    <button
      type="button"
      className={`${styles.mediaSingle} ${className ?? ''}`}
      onClick={(e) => open(index, (e.currentTarget as HTMLElement).getBoundingClientRect())}
    >
      {item.src && !fail ? (
        <img src={item.src} alt={item.label ?? ''} className={styles.mediaImg} onError={() => setFail(true)} />
      ) : (
        <span className={styles.placeholderLabel}>{item.label}</span>
      )}
      <span className={styles.mediaExpand}>
        <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
          <path d="M9 1h4v4M5 13H1V9M13 1L8 6M1 13l5-5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </span>
    </button>
  );
}

/* ───────────────────── Inline comparison ───────────────────── */

export function MediaCompare({ index, className }: { index: number; className?: string }) {
  const { items, open, getPos, setPos } = useMedia();
  const item = items[index];
  const rootRef = useRef<HTMLDivElement>(null);
  const openWithRect = () =>
    open(index, rootRef.current?.getBoundingClientRect());

  return (
    <div ref={rootRef} className={`${styles.mediaCompare} ${className ?? ''}`}>
      <CompareView
        item={item}
        pos={getPos(index)}
        onPos={(p) => setPos(index, p)}
        onSurfaceClick={openWithRect}
      />

      {/* Corner labels */}
      <span className={`${styles.compareCorner} ${styles.compareCornerLeft}`}>{item.beforeLabel}</span>
      <span className={`${styles.compareCorner} ${styles.compareCornerRight}`}>{item.afterLabel}</span>

      {/* Expand to fullscreen — в нижнем углу, чтобы не конфликтовать с лейблами сверху */}
      <button type="button" className={`${styles.mediaExpand} ${styles.mediaExpandCompare}`} onClick={openWithRect} aria-label="Open fullscreen">
        <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
          <path d="M9 1h4v4M5 13H1V9M13 1L8 6M1 13l5-5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
    </div>
  );
}

function LightboxSingle({ item }: { item: MediaItem }) {
  const [fail, setFail] = useState(false);
  if (item.src && !fail) {
    return (
      <img
        src={item.src}
        alt={item.label ?? ''}
        className={styles.lightboxImg}
        onError={() => setFail(true)}
      />
    );
  }
  return (
    <div className={styles.lightboxPlaceholder}>
      <span className={styles.placeholderLabel}>{item.label}</span>
    </div>
  );
}

/* ─────────────────────────── Lightbox ─────────────────────────── */

function Lightbox({ index, originRect, onClose, onPrev, onNext }: {
  index: number;
  originRect: DOMRect | null;
  onClose: () => void;
  onPrev: () => void;
  onNext: () => void;
}) {
  const { items, getPos, setPos } = useMedia();
  const item = items[index];
  const overlayRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const closing = useRef(false);

  // Плавное раскрытие на фулскрин из позиции/размера миниатюры (один раз при открытии)
  useGSAP(
    () => {
      const overlay = overlayRef.current;
      const stage = stageRef.current;
      if (!overlay || !stage) return;
      gsap.fromTo(overlay, { opacity: 0 }, { opacity: 1, duration: 0.3, ease: 'power2.out' });
      if (originRect && !prefersReducedMotion()) {
        const f = stage.getBoundingClientRect();
        gsap.from(stage, {
          x: originRect.left + originRect.width / 2 - (f.left + f.width / 2),
          y: originRect.top + originRect.height / 2 - (f.top + f.height / 2),
          scaleX: originRect.width / f.width,
          scaleY: originRect.height / f.height,
          opacity: 0.4,
          duration: 0.5,
          ease: 'power3.inOut',
        });
      } else {
        gsap.from(stage, { scale: 0.92, opacity: 0, duration: 0.35, ease: 'power2.out' });
      }
    },
    { scope: overlayRef }
  );

  // Плавное закрытие: схлопывание + затухание, потом реальное размонтирование
  const animateClose = () => {
    if (closing.current) return;
    closing.current = true;
    const overlay = overlayRef.current;
    const stage = stageRef.current;
    if (!overlay || !stage || prefersReducedMotion()) {
      onClose();
      return;
    }
    gsap.to(overlay, { opacity: 0, duration: 0.28, ease: 'power2.in' });
    gsap.to(stage, {
      scale: 0.9,
      opacity: 0,
      duration: 0.28,
      ease: 'power2.in',
      onComplete: onClose,
    });
  };

  // Свайп-навигация (мобилка): листаем влево/вправо.
  // Свайп, начатый на самом ползунке сравнения, не листает — двигает ручку.
  const touchStart = useRef<{ x: number; y: number; skip: boolean } | null>(null);
  const onTouchStart = (e: React.TouchEvent) => {
    const t = e.touches[0];
    const skip = !!(e.target as HTMLElement).closest(`.${styles.compareInner}`);
    touchStart.current = { x: t.clientX, y: t.clientY, skip };
  };
  const onTouchEnd = (e: React.TouchEvent) => {
    const start = touchStart.current;
    touchStart.current = null;
    if (!start || start.skip || items.length < 2) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - start.x;
    const dy = t.clientY - start.y;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) {
      if (dx < 0) onNext();
      else onPrev();
    }
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') animateClose();
      if (e.key === 'ArrowLeft') onPrev();
      if (e.key === 'ArrowRight') onNext();
    };
    window.addEventListener('keydown', onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [onClose, onPrev, onNext]);

  const content = (
    <div ref={overlayRef} className={styles.lightbox} onClick={animateClose} onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
      <button type="button" className={styles.lightboxClose} onClick={animateClose} aria-label="Close">
        <svg width="20" height="20" viewBox="0 0 20 20" fill="none">
          <path d="M5 5l10 10M15 5L5 15" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      </button>

      {items.length > 1 && (
        <button
          type="button"
          className={`${styles.lightboxArrow} ${styles.lightboxArrowLeft}`}
          onClick={(e) => { e.stopPropagation(); onPrev(); }}
          aria-label="Previous"
        >
          <svg width="22" height="22" viewBox="0 0 22 22" fill="none">
            <path d="M14 4l-7 7 7 7" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
      )}

      <div ref={stageRef} className={styles.lightboxStage} onClick={(e) => e.stopPropagation()}>
        {item.kind === 'compare' ? (
          <div className={styles.lightboxCompare}>
            <CompareView item={item} pos={getPos(index)} onPos={(p) => setPos(index, p)} />
            <span className={`${styles.compareCorner} ${styles.compareCornerLeft}`}>{item.beforeLabel}</span>
            <span className={`${styles.compareCorner} ${styles.compareCornerRight}`}>{item.afterLabel}</span>
          </div>
        ) : (
          <LightboxSingle item={item} />
        )}
      </div>

      {items.length > 1 && (
        <button
          type="button"
          className={`${styles.lightboxArrow} ${styles.lightboxArrowRight}`}
          onClick={(e) => { e.stopPropagation(); onNext(); }}
          aria-label="Next"
        >
          <svg width="22" height="22" viewBox="0 0 22 22" fill="none">
            <path d="M8 4l7 7-7 7" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
      )}
    </div>
  );

  if (typeof document === 'undefined') return null;
  return createPortal(content, document.body);
}

/* ─────────────────────────── Provider ─────────────────────────── */

export function MediaProvider({ items, children }: { items: MediaItem[]; children: ReactNode }) {
  const [openIndex, setOpenIndex] = useState<number | null>(null);
  const [originRect, setOriginRect] = useState<DOMRect | null>(null);
  const [positions, setPositions] = useState<Record<number, number>>({});

  const getPos = useCallback((i: number) => positions[i] ?? 50, [positions]);
  const setPos = useCallback((i: number, p: number) => {
    setPositions((prev) => ({ ...prev, [i]: p }));
  }, []);

  const open = useCallback((i: number, rect?: DOMRect) => {
    setOriginRect(rect ?? null);
    setOpenIndex(i);
  }, []);
  const close = useCallback(() => setOpenIndex(null), []);
  const prev = useCallback(() => {
    setOpenIndex((i) => (i === null ? i : (i - 1 + items.length) % items.length));
  }, [items.length]);
  const next = useCallback(() => {
    setOpenIndex((i) => (i === null ? i : (i + 1) % items.length));
  }, [items.length]);

  return (
    <Ctx.Provider value={{ items, open, getPos, setPos }}>
      {children}
      {openIndex !== null && (
        <Lightbox index={openIndex} originRect={originRect} onClose={close} onPrev={prev} onNext={next} />
      )}
    </Ctx.Provider>
  );
}

/** @deprecated use MediaProvider */
export { MediaProvider as CaseMediaProvider };
