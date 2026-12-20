"use client";

import { Moon, Sun } from "@phosphor-icons/react";
import { useEffect, useState } from "react";

type ThemeMode = "light" | "dark";
const STORAGE_KEY = "tailor-theme";

function applyTheme(mode: ThemeMode) {
  const root = document.documentElement;
  if (mode === "dark") {
    root.dataset.theme = "dark";
    root.classList.add("dark");
  } else {
    root.dataset.theme = "light";
    root.classList.remove("dark");
  }
}

export function ThemeToggle({
  showLabel = false,
  className = "",
}: {
  showLabel?: boolean;
  className?: string;
}) {
  const [theme, setTheme] = useState<ThemeMode>("light");
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      const current: ThemeMode =
        saved === "dark" || document.documentElement.dataset.theme === "dark"
          ? "dark"
          : "light";
      setTheme(current);
      applyTheme(current);
    } catch {
      // Ignore storage access errors
    }
  }, []);

  function toggleTheme() {
    const next: ThemeMode = theme === "dark" ? "light" : "dark";
    setTheme(next);
    applyTheme(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // Ignore storage access errors
    }
  }

  const isDark = mounted && theme === "dark";

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
      title={isDark ? "Switch to light mode" : "Switch to dark mode"}
      className={
        showLabel
          ? `flex w-full cursor-pointer items-center gap-2 rounded-[4px] px-2 py-1.5 text-[12px] font-medium text-[var(--color-muted)] transition-colors hover:bg-[var(--color-surface-subtle)] hover:text-[var(--color-ink)] ${className}`
          : `btn-secondary h-9 w-9 ${className}`
      }
    >
      {isDark ? (
        <Sun size={15} weight="bold" aria-hidden="true" />
      ) : (
        <Moon size={15} weight="bold" aria-hidden="true" />
      )}
      {showLabel ? <span>{isDark ? "Light mode" : "Dark mode"}</span> : null}
    </button>
  );
}
