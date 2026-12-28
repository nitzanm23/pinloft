/**
 * PinLoft: footer.
 *
 * The portfolio credit under the message box: what the project is, and who built it.
 */

import { CodeXml } from "lucide-react";

/**
 * The page footer.
 */
export function Credit() {
  return (
    <footer className="flex flex-wrap items-center justify-center gap-x-4 gap-y-0.5 px-4 pt-2 pb-3 text-center text-[0.8rem] text-muted">
      {/* A small logo before the credit (its own row on phones), light lettering in the dark
          theme as in the sidebar. */}
      <span className="flex max-sm:basis-full max-sm:justify-center">
        <img
          src={`${import.meta.env.BASE_URL}brand/logo.svg`}
          width="123"
          height="30"
          alt=""
          className="h-5 w-auto opacity-90 dark:hidden"
        />
        <img
          src={`${import.meta.env.BASE_URL}brand/logo-dark.svg`}
          width="123"
          height="30"
          alt=""
          className="hidden h-5 w-auto opacity-90 dark:block"
        />
      </span>
      <p>AI web app · Portfolio demonstration</p>
      <p>
        &copy; {new Date().getFullYear()} PinLoft. Built by{" "}
        <a
          href="https://nm-dev.com"
          target="_blank"
          rel="noopener noreferrer"
          className="font-bold text-ink no-underline transition-colors hover:text-accent"
        >
          <CodeXml
            size={14}
            aria-hidden="true"
            className="inline-block align-[-2px]"
          />
          &nbsp;NM Dev.
        </a>
      </p>
    </footer>
  );
}
