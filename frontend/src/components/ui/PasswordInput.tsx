"use client";

import { Eye, EyeSlash } from "@phosphor-icons/react";
import { type ChangeEvent, useState } from "react";

interface PasswordInputProps {
  id: string;
  name?: string;
  value: string;
  onChange: (event: ChangeEvent<HTMLInputElement>) => void;
  autoComplete?: string;
  minLength?: number;
  required?: boolean;
  placeholder?: string;
  className?: string;
}

export function PasswordInput({
  id,
  name = "password",
  value,
  onChange,
  autoComplete = "current-password",
  minLength,
  required = false,
  placeholder,
  className = "",
}: PasswordInputProps) {
  const [visible, setVisible] = useState(false);

  return (
    <div className="relative">
      <input
        id={id}
        name={name}
        type={visible ? "text" : "password"}
        required={required}
        minLength={minLength}
        autoComplete={autoComplete}
        placeholder={placeholder}
        value={value}
        onChange={onChange}
        className={`input-dossier h-10 w-full pl-3 pr-10 text-[14px] ${className}`}
      />
      <button
        type="button"
        onClick={() => setVisible((prev) => !prev)}
        aria-label={visible ? "Hide password" : "Show password"}
        aria-pressed={visible}
        className="absolute right-1.5 top-1/2 inline-flex h-7 w-7 -translate-y-1/2 cursor-pointer items-center justify-center rounded-[3px] text-[var(--color-muted)] transition-colors hover:bg-[var(--color-surface-subtle)] hover:text-[var(--color-ink)]"
      >
        {visible ? (
          <EyeSlash size={16} weight="regular" aria-hidden="true" />
        ) : (
          <Eye size={16} weight="regular" aria-hidden="true" />
        )}
      </button>
    </div>
  );
}
