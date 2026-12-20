import React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { usePlatform } from '../context/PlatformContext';
import type { BreadcrumbItem } from '../lib/seo';

interface BreadcrumbsProps {
  items: BreadcrumbItem[];
  className?: string;
}

export const Breadcrumbs: React.FC<BreadcrumbsProps> = ({ items, className = '' }) => {
  const { locale, navigate } = usePlatform();
  if (!items || items.length < 2) return null;

  const isEn = locale === 'en';
  const Separator = isEn ? ChevronRight : ChevronLeft;

  return (
    <nav
      aria-label={isEn ? 'Breadcrumb' : 'مسار التنقل'}
      className={`text-xs text-[#292D33]/75 ${className}`}
    >
      <ol className="flex flex-wrap items-center gap-1.5">
        {items.map((item, idx) => {
          const isLast = idx === items.length - 1;
          return (
            <li key={`${item.href}-${idx}`} className="inline-flex items-center gap-1.5">
              {idx > 0 && <Separator className="h-3.5 w-3.5 text-[#B89A62]/80 shrink-0" aria-hidden="true" />}
              {isLast ? (
                <span aria-current="page" className="font-semibold text-[#111318]">
                  {item.label}
                </span>
              ) : (
                <a
                  href={item.href}
                  onClick={(e) => {
                    e.preventDefault();
                    navigate(item.href);
                  }}
                  className="hover:text-[#B89A62] transition-colors underline-offset-4 hover:underline"
                >
                  {item.label}
                </a>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
};
