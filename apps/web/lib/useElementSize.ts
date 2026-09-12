"use client";

import { useCallback, useRef, useState } from "react";
import type { Size } from "./tableLayout";

/**
 * Live content-box size of one element, via ResizeObserver. Returns a
 * callback ref rather than a ref object so it also works for elements that
 * mount after the component does (the table only exists once a game starts).
 * The content box excludes padding, which is how a zone reserves room (for
 * the run's center stage, say) without its card-fitting math needing to know.
 */
export function useElementSize<T extends HTMLElement>(): [(element: T | null) => void, Size] {
  const [size, setSize] = useState<Size>({ width: 0, height: 0 });
  const observerRef = useRef<ResizeObserver | null>(null);

  const ref = useCallback((element: T | null) => {
    observerRef.current?.disconnect();
    observerRef.current = null;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => {
      if (!entry) return;
      const width = Math.floor(entry.contentRect.width);
      const height = Math.floor(entry.contentRect.height);
      setSize((prev) => (prev.width === width && prev.height === height ? prev : { width, height }));
    });
    observer.observe(element);
    observerRef.current = observer;
  }, []);

  return [ref, size];
}
