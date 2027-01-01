'use client';

import React, { useEffect } from 'react';
import { notFound, useParams } from 'next/navigation';
import { SidebarNavItem } from '@/types';
import { useQuery } from '@tanstack/react-query';
import { Button, Text } from 'opub-ui';

import { useDashboardStore } from '@/config/store';
import { GraphQL } from '@/lib/api';
import { cn } from '@/lib/utils';
import BreadCrumbs from '@/components/BreadCrumbs';
import { Loading } from '@/components/loading';
import { DashboardNav } from '../../components/dashboard-nav';
import { MobileDashboardNav } from '../../components/mobile-dashboard-nav';
import styles from '../../components/styles.module.scss';
import ActivityNotice from './activity/ActivityNotice';
import { useActivityLogEnabled } from './activity/use-activity';
import { useCanPublishHere } from './provider-flow/review/use-review';
import { getOrgDetailsQryDoc, organizationDashboardQueryKey } from './schema';

interface DashboardLayoutProps {
  children?: React.ReactNode;
}

export default function OrgDashboardLayout({ children }: DashboardLayoutProps) {
  const [isOpened, setIsOpened] = React.useState(false);
  const params = useParams<{ entityType: string; entitySlug: string }>();
  const { setEntityDetails, entityDetails, userDetails } = useDashboardStore();
  const isOrganization = params.entityType === 'organization';
  const currentUserId = userDetails?.me?.id;

  // organizations(slug) returns this organisation only when the caller is a
  // member, or a superuser. Anyone else gets an empty list.
  const EntityDetailsQryRes = useQuery(
    organizationDashboardQueryKey(
      params.entityType,
      params.entitySlug,
      currentUserId ?? ''
    ),
    () =>
      GraphQL(
        getOrgDetailsQryDoc,
        {
          [params.entityType]: params.entitySlug,
        },
        { slug: params.entitySlug }
      ),
    { enabled: isOrganization && Boolean(currentUserId) }
  );

  // The menu offers Reviews only to those the server lets publish.
  const { canPublish } = useCanPublishHere();
  const activityEnabled = useActivityLogEnabled();

  useEffect(() => {
    if (EntityDetailsQryRes.data) {
      setEntityDetails(EntityDetailsQryRes.data);
    }
  }, [EntityDetailsQryRes.data, setEntityDetails]);

  if (
    process.env.NEXT_PUBLIC_DATASPACE_FEATURE_ENABLED !== 'true' &&
    params.entityType === 'dataspace'
  ) {
    return notFound();
  }

  const orgAccessPending =
    isOrganization &&
    (!currentUserId ||
      EntityDetailsQryRes.isLoading ||
      !EntityDetailsQryRes.isFetched);

  if (orgAccessPending) {
    return <Loading />;
  }

  if (isOrganization && EntityDetailsQryRes.isError) {
    return (
      <div className="flex h-[680px] w-full flex-col items-center justify-center gap-4">
        <Text>Couldn&apos;t confirm your access to this organisation.</Text>
        <Button onClick={() => EntityDetailsQryRes.refetch()}>Try again</Button>
      </div>
    );
  }

  if (isOrganization && !EntityDetailsQryRes.data?.organizations?.[0]) {
    return notFound();
  }

  const orgSidebarNav: Array<SidebarNavItem> = [
    {
      title: 'Datasets',
      href: `/dashboard/${params.entityType}/${params.entitySlug}/dataset`,
      icon: 'dataset',
    },

    ...(params.entityType === 'organization'
      ? ([
          {
            title: 'Admin & Members',
            href: `/dashboard/${params.entityType}/${params.entitySlug}/admin`,
            icon: 'star',
          },
        ] satisfies SidebarNavItem[])
      : []),
    ...(isOrganization && canPublish
      ? ([
          {
            title: 'Reviews',
            href: `/dashboard/${params.entityType}/${params.entitySlug}/reviews`,
            icon: 'checkmark',
          },
        ] satisfies SidebarNavItem[])
      : []),
    ...(canPublish && activityEnabled
      ? ([
          {
            title: 'Activity',
            href: `/dashboard/${params.entityType}/${params.entitySlug}/activity`,
            icon: 'history',
          },
        ] satisfies SidebarNavItem[])
      : []),
    {
      title: 'Use Cases',
      href: `/dashboard/${params.entityType}/${params.entitySlug}/usecases`,
      icon: 'folderStats',
    },
    {
      title: 'AI Models',
      href: `/dashboard/${params.entityType}/${params.entitySlug}/aimodels`,
      icon: 'iconCpu',
    },
    {
      title: 'Publications',
      href: `/dashboard/${params.entityType}/${params.entitySlug}/publications`,
      icon: 'publication',
    },
    {
      title: 'Collaboratives',
      href: `/dashboard/${params.entityType}/${params.entitySlug}/collaboratives`,
      icon: 'userList',
    },
    {
      title: 'Charts',
      href: `/dashboard/${params.entityType}/${params.entitySlug}/charts`,
      icon: 'IconChartDots2',
    },
    {
      title: 'Events',
      href: `/dashboard/${params.entityType}/${params.entitySlug}/events`,
      icon: 'calendarEvent',
    },
    {
      title: 'Profile',
      href: `/dashboard/${params.entityType}/${params.entitySlug}/profile`,
      icon: 'user',
    },
  ];

  return (
    <>
      <BreadCrumbs
        data={
          params.entityType === 'organization'
            ? [
                { href: '/', label: 'Home' },
                {
                  href: '/dashboard',
                  label: 'User Dashboard',
                },
                {
                  href: `/dashboard/${params.entityType}`,
                  label: 'My Organizations',
                },
                {
                  href: '',
                  label:
                    EntityDetailsQryRes.data?.organizations[0]?.name ||
                    params.entitySlug,
                },
              ]
            : [
                { href: '/', label: 'Home' },
                {
                  href: '/dashboard',
                  label: 'User Dashboard',
                },
                {
                  href: `/dashboard/`,
                  label: 'My Dashboard',
                },
              ]
        }
      />
      <div
        className={cn(
          'relative flex flex-col md:flex-row',
          'bg-[var(--page-background)] p-4 md:flex'
        )}
      >
        <DashboardNav
          items={orgSidebarNav}
          entityDetails={
            params.entityType === 'organization'
              ? entityDetails?.organizations?.[0]
              : userDetails?.me
          }
          type={params.entityType}
        />

        <div className="z-1 basis-2 md:hidden">
          <MobileDashboardNav
            setIsOpened={setIsOpened}
            isOpened={isOpened}
            items={orgSidebarNav}
          />
        </div>
        <div className={cn(styles.Main)}>
          {activityEnabled && currentUserId ? (
            <ActivityNotice
              key={params.entitySlug}
              userId={String(currentUserId)}
              slug={params.entitySlug}
            />
          ) : null}
          {children}
        </div>
      </div>
    </>
  );
}
