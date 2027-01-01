'use client';

import Image from 'next/image';
import Link from 'next/link';
import { Icon, Text } from 'opub-ui';
import { useMemo, useSyncExternalStore } from 'react';

import { cn } from '@/lib/utils';
import { Icons } from '@/components/icons';
import { isCollaborativeSubdomainHost } from '@/lib/collaborativesRouting';
import styles from './styles.module.scss';

const getPlatformPageUrl = (pagePath: string, locale?: string) => {
  const normalizedPagePath = pagePath.startsWith('/') ? pagePath : `/${pagePath}`;

  // Removes trailing slash
  const platformBaseUrl = (process.env.NEXT_PUBLIC_PLATFORM_URL || '').replace(
    /\/$/,
    ''
  );
  const localeSegment = locale ? `/${locale}` : '';

  if (!platformBaseUrl) {
    return `${localeSegment}${normalizedPagePath}`;
  }

  return `${platformBaseUrl}${localeSegment}${normalizedPagePath}`;
};

const MainFooter = () => {
  const isCollaborativeSubdomain = useSyncExternalStore(
    () => () => {},
    () => isCollaborativeSubdomainHost(window.location.hostname),
    () => false
  );

  const currentLocale = useMemo(() => {
    if (typeof window === 'undefined') return undefined;
    const match = window.location.pathname.match(/^\/([a-z]{2})(\/|$)/i);
    return match?.[1]?.toLowerCase();
  }, []);

  const aboutUsHref = isCollaborativeSubdomain
    ? getPlatformPageUrl('/about-us', currentLocale)
    : '/about-us';

  const privacyHref = isCollaborativeSubdomain
    ? getPlatformPageUrl('/privacy', currentLocale)
    : '/privacy';

  const socialMedia = [
    {
      icon: Icons.github,
      link: 'https://github.com/civicdatalab',
      label: 'CivicDataLab on GitHub',
    },
    {
      icon: Icons.linkedin,
      link: 'https://www.linkedin.com/company/civicdatalab',
      label: 'CivicDataLab on LinkedIn',
    },
    {
      icon: Icons.twitter,
      link: 'https://twitter.com/civicdatalab',
      label: 'CivicDataLab on Twitter',
    },
    {
      icon: Icons.facebook,
      link: 'https://facebook.com/civicdatalab',
      label: 'CivicDataLab on Facebook',
    },
  ];
  return (
    <div className="bg-primaryBlue">
      <div className="relative flex flex-col items-center gap-5 px-4 py-6 text-center lg:flex-row lg:flex-wrap lg:justify-between lg:gap-2 lg:px-20 lg:py-6 lg:text-left">
        <div className="flex gap-6 uppercase text-sm lg:text-base">
          <Link href={aboutUsHref}>
            <Text color="onBgDefault">About Us</Text>
          </Link>
          <Link href={'mailto:info@civicdatalab.in'}>
            <Text color="onBgDefault">Contact Us</Text>
          </Link>
          <Link href={privacyHref}>
            <Text color="onBgDefault">Privacy</Text>
          </Link>
        </div>
        <div className="flex lg:hidden gap-3">
          {socialMedia.map((item, index) => (
            <Link
              key={index}
              href={item.link}
              target="_blank"
              aria-label={item.label}
              className="flex h-10 w-10 items-center justify-center rounded-full bg-tertiaryAccent"
            >
              <Icon
                className={cn(styles.FooterIcons)}
                source={item.icon}
                size={20}
              />
            </Link>
          ))}
        </div>
        <div className="hidden lg:flex gap-3 absolute left-1/2 transform -translate-x-1/2 lg:static lg:transform-none">
          {socialMedia.map((item, index) => (
            <Link
              key={index}
              href={item.link}
              target="_blank"
              aria-label={item.label}
              className="flex h-10 w-10 items-center justify-center rounded-full bg-tertiaryAccent"
            >
              <Icon
                className={cn(styles.FooterIcons)}
                source={item.icon}
                size={20}
              />
            </Link>
          ))}
        </div>
        <div className="text-white text-xs lg:text-base">
          <Text color="onBgDefault">
            Made in India. A{' '}
            <span className="bhashini-skip-translation">DataSpace</span> product
            by{' '}
          </Text>
          <Link
            href={'https://www.civicdatalab.in'}
            target="_blank"
            className="inline-flex items-center gap-1 bhashini-skip-translation"
          >
            <Text color="onBgDefault">CivicDataLab</Text>
            <Image
              src={'/cdl.svg'}
              width={32}
              height={32}
              className="lg:w-10 lg:h-10"
              alt="CDL logo"
            />
          </Link>
        </div>
      </div>
    </div>
  );
};

export default MainFooter;