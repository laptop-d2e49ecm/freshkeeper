"use client";

import { useEffect, useState } from "react";

interface BlurTextProps {
  text: string;
  className?: string;
  delayMs?: number;
  stepMs?: number;
}

/**
 * Inspired by React Bits (reactbits.dev) BlurText:
 * Staggered unblur + gentle upward settle on mount.
 */
export function BlurText({
  text,
  className = "",
  delayMs = 40,
  stepMs = 36,
}: BlurTextProps) {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const id = requestAnimationFrame(() => setVisible(true));
    return () => cancelAnimationFrame(id);
  }, [text]);

  const segments = Array.from(text);

  return (
    <span className={className} aria-label={text}>
      {segments.map((char, idx) => (
        <span
          key={`${char}-${idx}`}
          aria-hidden="true"
          style={{
            transitionDelay: `${delayMs + idx * stepMs}ms`,
          }}
          className={`inline-block transition-all duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] ${
            visible
              ? "opacity-100 blur-0 translate-y-0"
              : "opacity-0 blur-[6px] translate-y-2"
          }`}
        >
          {char === " " ? "\u00A0" : char}
        </span>
      ))}
    </span>
  );
}
