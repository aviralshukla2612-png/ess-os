"use client";

import React, { useEffect, useState } from "react";
import { Sun, Moon, Monitor } from "lucide-react";

type ThemeMode = "light" | "dark" | "system";

function applyTheme(mode: ThemeMode) {
  const root = document.documentElement;
  const isDark =
    mode === "dark" ||
    (mode === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
  root.classList.toggle("dark", isDark);
  root.classList.toggle("light", !isDark);
}

export function ThemeToggle() {
  const [theme, setTheme] = useState<ThemeMode>("light");

  useEffect(() => {
    const saved = (localStorage.getItem("ess-theme") as ThemeMode | null) || "light";
    setTheme(saved);
    applyTheme(saved);

    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => {
      if ((localStorage.getItem("ess-theme") || "light") === "system") {
        applyTheme("system");
      }
    };
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, []);

  const handleSetTheme = (mode: ThemeMode) => {
    setTheme(mode);
    localStorage.setItem("ess-theme", mode);
    applyTheme(mode);
  };

  const items: { id: ThemeMode; label: string; icon: React.ReactNode }[] = [
    { id: "light", label: "Light mode", icon: <Sun className="w-3.5 h-3.5" /> },
    { id: "dark", label: "Dark mode", icon: <Moon className="w-3.5 h-3.5" /> },
    { id: "system", label: "System preference", icon: <Monitor className="w-3.5 h-3.5" /> },
  ];

  return (
    <div
      role="group"
      aria-label="Theme switcher"
      className="inline-flex items-center gap-0.5 p-0.5 rounded-lg bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800"
    >
      {items.map((item) => {
        const active = theme === item.id;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => handleSetTheme(item.id)}
            aria-label={item.label}
            aria-pressed={active}
            title={item.label}
            className={`p-1.5 rounded-md transition-colors ${
              active
                ? "bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-50 shadow-xs"
                : "text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100"
            }`}
          >
            {item.icon}
          </button>
        );
      })}
    </div>
  );
}
