import type { ReactNode } from 'react';

interface CardGridProps {
  children: ReactNode;
  className?: string;
}

/**
 * Shared CardGrid:
 * - Mobile (0-639px): 1 column
 * - Tablet (640-1023px): 2 columns
 * - Desktop (1024px+): 3 columns
 */
export function CardGrid({ children, className = '' }: CardGridProps) {
  return (
    <div
      className={`grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-[repeat(3,minmax(0,1fr))] gap-4 sm:gap-5 min-w-0 ${className}`.trim()}
    >
      {children}
    </div>
  );
}
