"use client";
import React, { useEffect, useRef, useState } from "react";

interface ParsedMetric {
  prefix: string;
  num: number;
  decimals: number;
  suffix: string;
}

function parseMetric(raw: string): ParsedMetric | null {
  const m = raw.match(/^([^0-9-]*)(-?\d+(?:\.\d+)?)(.*)$/);
  if (!m) return null;
  const num = Number(m[2]);
  if (!Number.isFinite(num)) return null;
  const dotIdx = m[2].indexOf(".");
  const decimals = dotIdx === -1 ? 0 : m[2].length - dotIdx - 1;
  return { prefix: m[1], num, decimals, suffix: m[3] };
}

export function AnimatedTextValue({
  value,
  className,
}: {
  value: string;
  className?: string;
}) {
  const [display, setDisplay] = useState(value);
  const prevRef = useRef(value);

  useEffect(() => {
    const prevValue = prevRef.current;
    prevRef.current = value;
    if (prevValue === value) return;

    const from = parseMetric(prevValue);
    const to = parseMetric(value);
    const reduced =
      typeof window === "undefined" ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    let rafId = 0;
    if (reduced || !from || !to || from.prefix !== to.prefix || from.suffix !== to.suffix) {
      rafId = requestAnimationFrame(() => setDisplay(value));
      return () => cancelAnimationFrame(rafId);
    }

    const duration = 360;
    const start = performance.now();

    const tick = (now: number) => {
      const elapsed = now - start;
      const t = Math.min(1, elapsed / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      const current = from.num + (to.num - from.num) * eased;
      if (t >= 1) {
        setDisplay(value);
      } else {
        setDisplay(`${to.prefix}${current.toFixed(to.decimals)}${to.suffix}`);
        rafId = requestAnimationFrame(tick);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [value]);

  return <span className={className}>{display}</span>;
}
