'use client';

import { useRouter } from 'next/navigation';

import { Icons } from '@/components/icons';

type BackButtonProps = {
  /** Used when there is no earlier page, e.g. a link opened in a new tab. */
  fallbackHref: string;
  className: string;
};

/**
 * Back control for public detail pages. It is a button, not a link: the loading
 * bar starts on every link click and does not stop on a history move.
 */
export function BackButton({ fallbackHref, className }: BackButtonProps) {
  const router = useRouter();

  return (
    <button
      type="button"
      onClick={() => {
        if (window.history.length > 1) router.back();
        else router.push(fallbackHref);
      }}
      className={`inline-flex w-fit cursor-pointer appearance-none items-center border-[0px] bg-transparent font-primary text-100 font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primaryBlue ${className}`}
    >
      <Icons.back size={16} stroke={2} className="shrink-0" aria-hidden />
      Back
    </button>
  );
}
