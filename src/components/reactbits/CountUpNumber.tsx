"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Inspired by React Bits (reactbits.dev) CountUp:
 * Smooth eased numerical roll-up for editorial counters.
 */
export function CountUpNumber({
  value,
  durationMs = 450,
  className = "",
}: {
  value: number;
  durationMs?: number;
  className?: string;
}) {
  const [display, setDisplay] = useState(value);
  const prevRef = useRef(value);

  useEffect(() => {
    const startVal = prevRef.current;
    const diff = value - startVal;
    if (diff === 0) return;

    const startTime = performance.now();
    let rafId = 0;

    function tick(now: number) {
      const elapsed = now - startTime;
      const progress = Math.min(1, elapsed / durationMs);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplay(Math.round(startVal + diff * eased));
      if (progress < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        prevRef.current = value;
      }
    }

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [value, durationMs]);

  return <span className={`tabular-nums ${className}`}>{display}</span>;
}
