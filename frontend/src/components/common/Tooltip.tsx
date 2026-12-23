import React, { useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

export interface TooltipProps {
  content: React.ReactNode;
  children: React.ReactNode;
  align?: 'center' | 'right' | 'left';
  side?: 'bottom' | 'top';
  className?: string;
  wrap?: boolean;
}

const VIEWPORT_MARGIN = 8;
const ANCHOR_GAP = 6;

/**
 * Collision-aware tooltip that portals to `document.body` and clamps/flips
 * to stay inside the viewport with an 8px margin at all screen widths.
 */
export const Tooltip: React.FC<TooltipProps> = ({
  content,
  children,
  align = 'center',
  side = 'bottom',
  className = 'relative inline-flex',
  wrap = false,
}) => {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ top: number; left: number; ready: boolean }>({
    top: 0,
    left: 0,
    ready: false,
  });
  const triggerRef = useRef<HTMLDivElement>(null);
  const tipRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    if (!open) {
      setPos((prev) => (prev.ready ? { ...prev, ready: false } : prev));
      return;
    }
    const updatePosition = () => {
      if (!triggerRef.current || !tipRef.current) return;
      const anchor = triggerRef.current.getBoundingClientRect();
      const tip = tipRef.current.getBoundingClientRect();
      const vw = window.innerWidth;
      const vh = window.innerHeight;

      let left: number;
      if (align === 'right') {
        left = anchor.right - tip.width;
      } else if (align === 'left') {
        left = anchor.left;
      } else {
        left = anchor.left + anchor.width / 2 - tip.width / 2;
      }

      if (left + tip.width > vw - VIEWPORT_MARGIN) {
        left = vw - VIEWPORT_MARGIN - tip.width;
      }
      if (left < VIEWPORT_MARGIN) {
        left = VIEWPORT_MARGIN;
      }

      let top: number;
      if (side === 'top') {
        top = anchor.top - ANCHOR_GAP - tip.height;
        if (top < VIEWPORT_MARGIN && anchor.bottom + ANCHOR_GAP + tip.height <= vh - VIEWPORT_MARGIN) {
          top = anchor.bottom + ANCHOR_GAP;
        }
      } else {
        top = anchor.bottom + ANCHOR_GAP;
        if (top + tip.height > vh - VIEWPORT_MARGIN && anchor.top - ANCHOR_GAP - tip.height >= VIEWPORT_MARGIN) {
          top = anchor.top - ANCHOR_GAP - tip.height;
        }
      }

      if (top < VIEWPORT_MARGIN) top = VIEWPORT_MARGIN;
      if (top + tip.height > vh - VIEWPORT_MARGIN) {
        top = Math.max(VIEWPORT_MARGIN, vh - VIEWPORT_MARGIN - tip.height);
      }

      setPos({ top, left, ready: true });
    };

    updatePosition();
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    return () => {
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
    };
  }, [open, align, side, content]);

  return (
    <div
      ref={triggerRef}
      className={className}
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
      onFocus={() => setOpen(true)}
      onBlur={() => setOpen(false)}
    >
      {children}
      {open &&
        content &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={tipRef}
            role="tooltip"
            style={{
              position: 'fixed',
              top: pos.top,
              left: pos.left,
              visibility: pos.ready ? 'visible' : 'hidden',
            }}
            className={`z-[9999] pointer-events-none bg-text-primary text-white text-[11px] font-medium py-1 px-2.5 rounded-card shadow-md ${
              wrap
                ? 'max-w-[min(360px,calc(100vw-16px))] whitespace-normal break-words'
                : 'max-w-[calc(100vw-16px)] whitespace-nowrap'
            }`}
          >
            {content}
          </div>,
          document.body
        )}
    </div>
  );
};
