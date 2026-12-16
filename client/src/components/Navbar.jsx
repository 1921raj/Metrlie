import { Palette, Scissors, Sparkles } from "lucide-react";

const THEME_OPTIONS = [
  { id: "white", label: "Crisp White" },
  { id: "soft-slate", label: "Soft Tint" },
];

export function Navbar({ isPublicReport, onNewAudit, theme, onChangeTheme }) {
  return (
    <header className="sticky top-0 z-30 border-b border-slate-200/90 bg-white/90 backdrop-blur-md">
      <div className="border-b border-emerald-200/70 bg-gradient-to-r from-emerald-50 via-white to-sky-50 px-4 py-1.5 text-center text-[11px] font-medium text-slate-700">
        <span className="inline-flex items-center gap-1.5">
          <Sparkles className="h-3 w-3 text-emerald-600" aria-hidden="true" />
          <span>
            Built for AI Founders &amp; VP Eng · Verified pricing across{" "}
            <strong className="text-slate-900">22 models &amp; 7 providers</strong> ·{" "}
            <a
              href="#meterline-spotlight"
              className="font-semibold text-emerald-700 underline decoration-emerald-500/50 underline-offset-2 hover:text-emerald-900"
            >
              Save an extra 20% with Meterline
            </a>
          </span>
        </span>
      </div>

      <nav
        aria-label="Primary navigation"
        className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3.5 sm:px-6"
      >
        <a
          href="/"
          onClick={(e) => {
            if (isPublicReport && onNewAudit) {
              e.preventDefault();
              onNewAudit();
            }
          }}
          className="flex items-center gap-2.5 text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 rounded-lg"
        >
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 shadow-sm">
            <Scissors className="h-4 w-4" aria-hidden="true" />
          </span>
          <span className="flex flex-col leading-tight">
            <span className="text-base font-extrabold tracking-tight text-slate-950">
              TokenCut
            </span>
            <span className="text-[11px] font-medium text-slate-500">
              by Meterline
            </span>
          </span>
        </a>

        <div className="flex items-center gap-3 sm:gap-5 text-sm">
          {onChangeTheme && (
            <div
              className="inline-flex items-center gap-0.5 sm:gap-1 rounded-lg border border-slate-200 bg-slate-50 p-1"
              role="group"
              aria-label="Background theme"
            >
              <Palette className="h-3.5 w-3.5 text-slate-500 ml-1.5 mr-0.5" aria-hidden="true" />
              {THEME_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onChangeTheme(opt.id)}
                  aria-pressed={theme === opt.id}
                  className={`rounded-md px-2 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                    theme === opt.id
                      ? "bg-white text-emerald-700 border border-emerald-200 shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          )}

          {!isPublicReport ? (
            <>
              <a
                href="#how-it-works"
                className="hidden md:inline-block font-medium text-slate-600 hover:text-slate-950 transition-colors"
              >
                How It Works
              </a>
              <a
                href="#workload-builder"
                className="hidden sm:inline-block font-medium text-slate-600 hover:text-slate-950 transition-colors"
              >
                Calculator
              </a>
              <a
                href="#faq"
                className="hidden sm:inline-block font-medium text-slate-600 hover:text-slate-950 transition-colors"
              >
                FAQ
              </a>
              <a
                href="#intake-box"
                className="btn-3d rounded-xl bg-emerald-600 px-4 py-2 text-xs sm:text-sm font-bold text-white hover:bg-emerald-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
              >
                Audit My Stack Free
              </a>
            </>
          ) : (
            <button
              type="button"
              onClick={onNewAudit}
              className="btn-3d rounded-xl bg-emerald-600 px-4 py-2 text-xs sm:text-sm font-bold text-white hover:bg-emerald-500 cursor-pointer"
            >
              Audit Your Own Stack
            </button>
          )}
        </div>
      </nav>
    </header>
  );
}
