"use client";

import React from "react";
import { BASE_PATH } from "@/lib/config";

export type BrandLogoSize = "xs" | "sm" | "md" | "lg";

const SIZE_CLASSES: Record<
  BrandLogoSize,
  { wrapper: string; bare: string; px: number }
> = {
  xs: {
    wrapper: "w-5 h-5 p-0.5 rounded-[5px] dark:w-4 dark:h-4 dark:p-0",
    bare: "w-4 h-4",
    px: 20,
  },
  sm: {
    wrapper: "w-7 h-7 p-1 rounded-md dark:w-6 dark:h-6 dark:p-0",
    bare: "w-6 h-6",
    px: 28,
  },
  md: {
    wrapper: "w-8 h-8 p-1.5 rounded-lg dark:w-7 dark:h-7 dark:p-0",
    bare: "w-7 h-7",
    px: 32,
  },
  lg: {
    wrapper: "w-9 h-9 p-1.5 rounded-lg dark:w-8 dark:h-8 dark:p-0",
    bare: "w-8 h-8",
    px: 36,
  },
};

interface BrandLogoProps {
  size?: BrandLogoSize;
  /** Keep emblem borderless on surfaces that are always obsidian-dark */
  alwaysBare?: boolean;
  className?: string;
  alt?: string;
}

/**
 * Single-source ESS metallic emblem.
 * - Dark mode: borderless silver chrome emblem sitting natively on obsidian surfaces.
 * - Light mode: framed in a crisp #09090B Obsidian Emblem Tile so the metallic silver
 *   strokes maintain 100% contrast on light backgrounds.
 */
export function BrandLogo({
  size = "md",
  alwaysBare = false,
  className = "",
  alt = "ESS OS Logo",
}: BrandLogoProps) {
  const spec = SIZE_CLASSES[size];

  if (alwaysBare) {
    return (
      <img
        src={`${BASE_PATH}/ess-logo.png`}
        alt={alt}
        width={spec.px}
        height={spec.px}
        className={`${spec.bare} object-contain select-none shrink-0 ${className}`}
      />
    );
  }

  return (
    <span
      className={`inline-flex items-center justify-center shrink-0 select-none bg-[#09090B] ring-1 ring-zinc-900/15 shadow-xs dark:bg-transparent dark:ring-0 dark:shadow-none transition-colors ${spec.wrapper} ${className}`}
    >
      <img
        src={`${BASE_PATH}/ess-logo.png`}
        alt={alt}
        width={spec.px}
        height={spec.px}
        className="w-full h-full object-contain"
      />
    </span>
  );
}
