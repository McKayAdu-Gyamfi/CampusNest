import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

// "Sarah Adjei" -> "SA"; falls back to "?" while the user isn't loaded.
export function getInitials(name?: string) {
  const letters = (name ?? "")
    .split(/[\s@.]+/)
    .filter(Boolean)
    .map((part) => part[0])
    .slice(0, 2)
    .join("")
    .toUpperCase()
  return letters || "?"
}

// "Ama Boateng" -> "Ama". Given an email it uses the part before the "@" up to the first "." "_" or "-"
// ("ama.boateng@school.edu.gh" -> "Ama"). Returns "" when there is nothing to use, so callers can
// leave the name out instead of greeting someone as "undefined".
export function firstName(nameOrEmail?: string | null) {
  const raw = (nameOrEmail ?? "").trim()
  if (!raw) return ""
  const word = raw.includes("@") ? raw.split("@")[0].split(/[._-]/)[0] : raw.split(/\s+/)[0]
  return word ? word.charAt(0).toUpperCase() + word.slice(1) : ""
}

