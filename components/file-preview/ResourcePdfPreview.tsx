'use client';

import { useQuery } from '@tanstack/react-query';

import { getResourceFileUrl } from '@/lib/resource-download';
import PdfPreview from './PdfPreview';
import { PdfPreviewSkeleton } from './PreviewSkeleton';

interface ResourcePdfPreviewProps {
  resourceId: string;
  height?: string;
  onError?: () => void;
}

/** PDF preview of a resource's file, which the backend serves only to signed-in users. */
export default function ResourcePdfPreview({
  resourceId,
  height,
  onError,
}: ResourcePdfPreviewProps) {
  // The presigned URL expires in minutes: never reuse a cached one.
  const {
    data: url,
    isLoading,
    isError,
  } = useQuery(
    ['resource-file-url', resourceId],
    () => getResourceFileUrl(resourceId),
    { cacheTime: 0, staleTime: 0 }
  );

  if (isLoading) return <PdfPreviewSkeleton height={height} />;
  if (isError) {
    return <p className="text-75 text-[#68686b]">PDF preview not available</p>;
  }
  if (!url) {
    return (
      <p className="text-75 text-[#68686b]">Sign in to preview this file.</p>
    );
  }
  return <PdfPreview url={url} height={height} onError={onError} />;
}
