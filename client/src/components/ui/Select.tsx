/**
 * PinLoft: select.
 *
 * A native <select> with a visible label, so it works with every keyboard, screen reader, and
 * phone picker. The label can be visually hidden where the context already shows it.
 */

import clsx from "clsx";
import { ChevronDown } from "lucide-react";
import { useId, type ReactNode } from "react";

interface SelectProps {
  label: string;
  name: string;
  value: string;
  onChange: (value: string) => void;
  options: Array<{ value: string; label: string }>;
  icon?: ReactNode;
  hideLabel?: boolean;
  disabled?: boolean;
  className?: string;
}

/**
 * A labelled dropdown.
 */
export function Select({
  label,
  name,
  value,
  onChange,
  options,
  icon,
  hideLabel,
  disabled,
  className,
}: SelectProps) {
  const id = useId();
  return (
    <div className={clsx("min-w-0", className)}>
      <label
        htmlFor={id}
        className={hideLabel ? "sr-only" : "mb-1.5 block text-sm font-medium"}
      >
        {label}
      </label>
      <div className="relative flex items-center">
        {icon && (
          <span className="pointer-events-none absolute left-2.5 text-muted">
            {icon}
          </span>
        )}
        <select
          id={id}
          name={name}
          value={value}
          disabled={disabled}
          onChange={(event) => onChange(event.target.value)}
          className={clsx(
            "h-9 w-full min-w-0 cursor-pointer appearance-none truncate rounded-lg border border-line bg-raised pr-8 text-sm text-ink transition-colors hover:border-muted/60 disabled:cursor-not-allowed disabled:opacity-50",
            icon ? "pl-8" : "pl-3",
          )}
        >
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        <ChevronDown
          size={15}
          aria-hidden="true"
          className="pointer-events-none absolute right-2.5 text-muted"
        />
      </div>
    </div>
  );
}
