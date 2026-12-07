"use client";

import { cn } from "@/lib/utils";
import { Loader2 } from "lucide-react";

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "secondary" | "ghost" | "danger" | "gold" | "purple";
  size?: "sm" | "md" | "lg";
  isLoading?: boolean;
  children: React.ReactNode;
}

/**
 * Chunky pixel-art button (RollerCoin-style).
 * States: hover (lift + brighten), active (press down), disabled (greyed), focus-visible (yellow outline).
 * Styles live in src/app/pixel-ui.css (.px-btn*).
 */
export function Button({
  variant = "primary",
  size = "md",
  isLoading = false,
  className,
  children,
  disabled,
  ...props
}: ButtonProps) {
  return (
    <button
      className={cn("px-btn", `px-btn-${variant}`, `px-btn-${size}`, className)}
      disabled={disabled || isLoading}
      {...props}
    >
      {isLoading && <Loader2 className="w-3 h-3 animate-spin" />}
      {children}
    </button>
  );
}
