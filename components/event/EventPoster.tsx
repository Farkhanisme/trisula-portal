"use client";

import { useState } from "react";

type EventPosterProps = {
  src: string | null;
  alt: string;
  name: string;
  className?: string;
  fallbackClassName?: string;
  initialsClassName?: string;
};

function initialsOf(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean).slice(0, 2);
  return words.map((word) => word[0]).join("").toUpperCase() || "TN";
}

export function EventPoster({
  src,
  alt,
  name,
  className,
  fallbackClassName,
  initialsClassName,
}: EventPosterProps) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        className={
          fallbackClassName ??
          "hero-mesh flex h-full w-full items-center justify-center bg-surface-2"
        }
      >
        <span
          aria-hidden="true"
          className={
            initialsClassName ??
            "font-display text-4xl font-semibold tracking-tight text-primary-text"
          }
        >
          {initialsOf(name)}
        </span>
      </div>
    );
  }

  return (
    <img
      alt={alt}
      className={className}
      loading="lazy"
      onError={() => setFailed(true)}
      src={src}
    />
  );
}
