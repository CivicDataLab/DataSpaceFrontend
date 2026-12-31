'use client';

// Docs: ../../architecture.md
import { useEffect } from 'react';
import { useParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { Button, Spinner, Text } from 'opub-ui';

import { GraphQL } from '@/lib/api';
import { ResourcesSection } from '../../components/resources/ResourcesSection';
import { FetchCollaborativeReview } from '../../wizard-documents';

export default function ContentPage() {
  const params = useParams<{
    entityType: string;
    entitySlug: string;
    id: string;
  }>();

  const collaborativeQuery = useQuery(
    [`collaborative_wizard_${params.id}`],
    () =>
      GraphQL(
        FetchCollaborativeReview,
        { [params.entityType]: params.entitySlug },
        { filters: { id: params.id } }
      ),
    { refetchOnMount: true }
  );
  const collaborative = collaborativeQuery.data?.collaboratives?.[0];
  const contentReady = Boolean(collaborative);

  useEffect(() => {
    if (!contentReady) return;
    const hash = window.location.hash.replace('#', '');
    if (!hash) return;
    const frame = window.requestAnimationFrame(() => {
      // A kind with nothing connected has no group: land on the card then.
      (
        document.getElementById(hash) ?? document.getElementById('resources')
      )?.scrollIntoView({
        behavior: 'smooth',
        block: 'start',
      });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [contentReady]);

  if (collaborativeQuery.isLoading) {
    return (
      <div className="flex h-48 items-center justify-center">
        <Spinner />
      </div>
    );
  }

  if (!collaborative) {
    return (
      <div
        role="alert"
        className="flex h-48 flex-col items-center justify-center gap-3"
      >
        <Text>This Collaborative could not be loaded.</Text>
        <Button
          kind="secondary"
          loading={collaborativeQuery.isFetching}
          onClick={() => void collaborativeQuery.refetch()}
        >
          Try again
        </Button>
      </div>
    );
  }

  return (
    <div className="px-0 sm:px-6">
      <ResourcesSection
        collaborative={collaborative}
        entityType={params.entityType}
        entitySlug={params.entitySlug}
        onChanged={collaborativeQuery.refetch}
      />
    </div>
  );
}
