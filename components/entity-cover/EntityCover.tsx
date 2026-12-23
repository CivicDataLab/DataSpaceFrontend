'use client';

import Image from 'next/image';
import Link from 'next/link';
import { IconCalendar, IconMapPin, IconUser } from '@tabler/icons-react';

import { BackButton } from '@/components/BackButton';
import MediaImage from '@/components/MediaImage';
import { publisherImageFallback } from '@/lib/public-entity';

export type EntityCoverPublisher = {
  name: string;
  href: string;
  imageSrc: string | null;
  imageAlt: string;
  kindLabel: string;
  isPerson: boolean;
};

export type EntityCoverMeta = {
  id: 'location' | 'published';
  label: string;
};

type EntityCoverProps = {
  backHref: string;
  title: string;
  description?: string | null;
  imageSrc?: string | null;
  imageAlt: string;
  publisher?: EntityCoverPublisher | null;
  meta?: EntityCoverMeta[];
  /** Show the whole cover image instead of cropping it to fill. */
  fitImages?: boolean;
  /** Put the cover image on a light blue band; off leaves it transparent. */
  showImageBackdrop?: boolean;
};

const META_ICON = {
  location: IconMapPin,
  published: IconCalendar,
} as const;

const PAGE_GUTTER =
  'mx-auto box-border w-full max-w-[1480px] px-4 md:px-6 lg:px-8 xl:px-10';

export function EntityCover({
  backHref,
  title,
  description,
  imageSrc,
  imageAlt,
  publisher,
  meta = [],
  fitImages = false,
  showImageBackdrop = true,
}: EntityCoverProps) {
  return (
    <>
      <section className="bg-white">
        <div className={`${PAGE_GUTTER} pb-8 pt-10 sm:pt-14`}>
          <div className="w-full">
            <BackButton
              fallbackHref={backHref}
              className="gap-1.5 rounded-1 p-0 leading-[18px] text-[#0a0a0a]/75 hover:text-[#0a0a0a]"
            />

            {meta.length > 0 ? <CoverMeta meta={meta} /> : null}

            <h1 className="mt-5 text-pretty font-primary text-[38px] font-semi-bold leading-[41.8px] text-[#0a0a0a]">
              {title}
            </h1>
            {description ? (
              <p className="mt-4 max-w-3xl text-200 font-regular leading-[20px] text-[#0a0a0a]/75">
                {description}
              </p>
            ) : null}
            {publisher ? (
              <Link
                href={publisher.href}
                className="mt-6 inline-flex items-center gap-3 rounded-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primaryBlue"
              >
                {publisher.imageSrc ? (
                  <MediaImage
                    src={publisher.imageSrc}
                    fallback={publisherImageFallback(publisher.href)}
                    alt={publisher.imageAlt}
                    width={44}
                    height={44}
                    className={
                      publisher.isPerson
                        ? 'h-11 w-11 rounded-full object-cover'
                        : 'box-border h-11 w-11 rounded-full border-1 border-solid border-baseGraySlateSolid6 bg-surfaceDefault object-contain p-1'
                    }
                  />
                ) : (
                  <span
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-baseGraySlateSolid4"
                    aria-hidden
                  >
                    <IconUser
                      size={22}
                      stroke={1.75}
                      className="text-baseGraySlateSolid11"
                    />
                  </span>
                )}
                <span>
                  <span className="block text-100 font-medium leading-[18px] text-[#0a0a0a]">
                    {publisher.name}
                  </span>
                  <span className="block text-75 font-regular leading-1 text-[#6B6B6B]">
                    {publisher.kindLabel}
                  </span>
                </span>
              </Link>
            ) : null}
          </div>
        </div>
      </section>

      {imageSrc ? (
        <section
          className={showImageBackdrop ? 'bg-baseBlueSolid4' : undefined}
        >
          <div className={`${PAGE_GUTTER} py-8 sm:py-10`}>
            {fitImages ? (
              // Natural size, so the rounded corners sit on the image itself.
              <Image
                src={imageSrc}
                alt={imageAlt}
                width={1152}
                height={439}
                sizes="(min-width: 1024px) 1152px, 100vw"
                className="mx-auto block h-auto max-h-[540px] w-auto max-w-full rounded-[18px]"
                unoptimized
                priority
              />
            ) : (
              <div className="relative aspect-[2/1] w-full overflow-hidden rounded-[18px] lg:aspect-[21/8]">
                <Image
                  src={imageSrc}
                  alt={imageAlt}
                  fill
                  sizes="(min-width: 1024px) 1152px, 100vw"
                  className="object-cover"
                  unoptimized
                  priority
                />
              </div>
            )}
          </div>
        </section>
      ) : null}
    </>
  );
}

function CoverMeta({ meta }: { meta: EntityCoverMeta[] }) {
  return (
    <div className="mt-5 flex flex-wrap items-center gap-3 text-100 text-textSubdued">
      {meta.map((item, index) => {
        const MetaIcon = META_ICON[item.id];
        return (
          <span key={item.id} className="inline-flex items-center gap-3">
            {index > 0 ? (
              <span className="h-4 w-px bg-baseGraySlateSolid6" aria-hidden />
            ) : null}
            <span className="inline-flex items-center gap-2">
              <MetaIcon
                size={16}
                stroke={item.id === 'location' ? 2 : 1.75}
                aria-hidden
              />
              {item.label}
            </span>
          </span>
        );
      })}
    </div>
  );
}
