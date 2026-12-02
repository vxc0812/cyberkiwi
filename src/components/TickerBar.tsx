import React, { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { NewsItem, AccentColor } from '../types';
import { getAccent } from '../utils/theme';
import { Language, getTranslation } from '../i18n/translations';

interface TickerBarProps {
  items: NewsItem[];
  onSelectArticle: (item: NewsItem) => void;
  theme: 'dark' | 'light';
  accentColor?: AccentColor;
  language?: Language;
}

const MAX_HEADLINES = 7;

function severityFor(item: NewsItem): 'critical' | 'high' | 'update' {
  if (item.cveData?.severity === 'CRITICAL' || item.isBreaking) return 'critical';
  if (item.cveData?.severity === 'HIGH' || item.sourceCategory === 'vulnerabilities') return 'high';
  return 'update';
}

export const TickerBar: React.FC<TickerBarProps> = ({ items, onSelectArticle, theme, accentColor, language = 'en' }) => {
  const t = getTranslation(language);
  const acc = getAccent(accentColor);
  const scrollRef = useRef<HTMLDivElement>(null);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);
  const headlines = Array.from(new Map(items.map((item) => [item.id, item])).values()).slice(0, MAX_HEADLINES);

  useEffect(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    const updatePreference = () => setPrefersReducedMotion(media.matches);
    updatePreference();
    media.addEventListener?.('change', updatePreference);
    return () => media.removeEventListener?.('change', updatePreference);
  }, []);

  if (headlines.length === 0) return null;

  const scrollHeadlines = (direction: -1 | 1) => {
    scrollRef.current?.scrollBy({
      left: direction * Math.max(260, scrollRef.current.clientWidth * 0.72),
      behavior: prefersReducedMotion ? 'auto' : 'smooth',
    });
  };

  return (
    <div className="max-w-[1680px] w-full mx-auto px-4 sm:px-6 lg:px-8 pt-4">
      <section
        aria-label={t.ticker.latestAlerts}
        className={`w-full overflow-hidden rounded-card border shadow-md ${
          theme === 'dark'
            ? 'bg-gradient-to-r from-amber-950/40 via-[#19150d] to-amber-950/40 border-amber-500/40 text-neutral-200'
            : 'bg-amber-50 border-amber-300 text-amber-950'
        }`}
      >
        <div className="flex items-center gap-2 px-3 py-2 sm:px-4">
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <span className={`inline-flex shrink-0 items-center gap-1.5 text-sm font-black ${acc.text}`}>
              <span aria-hidden="true" className={`h-2 w-2 rounded-full ${acc.bg}`} />
              {t.ticker.latestAlerts}
            </span>
            <span className="hidden text-sm text-neutral-400 sm:inline">{headlines.length} {t.nav.articles}</span>
          </div>

          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={() => scrollHeadlines(-1)}
              aria-label={t.ticker.previous}
              className={`rounded-chip border p-1.5 transition-colors ${
                theme === 'dark'
                  ? 'border-neutral-700 text-neutral-300 hover:bg-neutral-800'
                  : 'border-amber-300 text-amber-800 hover:bg-amber-100'
              }`}
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => scrollHeadlines(1)}
              aria-label={t.ticker.next}
              className={`rounded-chip border p-1.5 transition-colors ${
                theme === 'dark'
                  ? 'border-neutral-700 text-neutral-300 hover:bg-neutral-800'
                  : 'border-amber-300 text-amber-800 hover:bg-amber-100'
              }`}
            >
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div
          id="latest-alerts"
          ref={scrollRef}
          tabIndex={0}
          role="region"
          aria-label={t.ticker.latestAlerts}
          className={`flex snap-x snap-mandatory gap-2 overflow-x-auto border-t px-3 py-2 no-scrollbar sm:px-4 ${
            theme === 'dark' ? 'border-neutral-800/80' : 'border-amber-200'
          }`}
        >
          {headlines.map((item) => {
            const severity = severityFor(item);
            const severityStyles = severity === 'critical'
              ? 'border-red-500/40 bg-red-500/10 text-red-300'
              : severity === 'high'
                ? 'border-orange-500/40 bg-orange-500/10 text-orange-300'
                : theme === 'dark'
                  ? 'border-neutral-800 bg-neutral-900/70 text-neutral-200'
                  : 'border-amber-200 bg-white/70 text-neutral-900';

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectArticle(item)}
                className={`group min-w-[min(82vw,23rem)] snap-start rounded-control border px-3 py-2 text-left transition-colors hover:border-amber-400/70 ${severityStyles}`}
              >
                <span className="block truncate text-sm font-bold leading-snug group-hover:text-amber-300">{item.displayTitle ?? item.title}</span>
                <span className="mt-1 block truncate text-sm opacity-70">{item.sourceName}</span>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
};
