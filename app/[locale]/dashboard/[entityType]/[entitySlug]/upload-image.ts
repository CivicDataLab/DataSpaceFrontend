import { graphql } from '@/gql';
import type { AssetUsage } from '@/gql/generated/graphql';

import { GraphQLClient } from '@/lib/api';
import {
  IMAGE_UPLOAD_HINT,
  IMAGE_UPLOAD_TYPES,
  MAX_IMAGE_UPLOAD_BYTES,
} from '@/lib/image-upload';

const requestAssetUpload = graphql(`
  mutation RequestAssetUpload(
    $contentType: String!
    $usedIn: AssetUsage!
    $name: String
  ) {
    requestAssetUpload(
      contentType: $contentType
      usedIn: $usedIn
      name: $name
    ) {
      success
      errors {
        nonFieldErrors
      }
      data {
        url
        fields {
          name
          value
        }
        asset {
          id
        }
      }
    }
  }
`);

const confirmAssetUpload = graphql(`
  mutation ConfirmAssetUpload($assetId: UUID!) {
    confirmAssetUpload(assetId: $assetId) {
      success
      errors {
        nonFieldErrors
      }
      data {
        url
      }
    }
  }
`);

const UPLOAD_FAILED = 'Could not upload the image. Please try again.';

/** A problem whose message can be shown to the person uploading. */
class ImageUploadError extends Error {}

interface UploadOptions {
  usedIn: AssetUsage;
  /** The item's `urlSlug`. Deleting the item finds its images by the id at the end. */
  urlSlug?: string | null;
  ownerArgs: Record<string, string>;
}

/** Sends an image straight to S3, has the backend check it, and returns its public URL. */
export async function uploadImage(
  file: File,
  options: UploadOptions
): Promise<string> {
  try {
    return await requestSendAndConfirm(file, options);
  } catch (error) {
    if (error instanceof ImageUploadError) throw error;
    // Network and GraphQL errors carry request details, not something to show.
    throw new ImageUploadError(UPLOAD_FAILED);
  }
}

async function requestSendAndConfirm(
  file: File,
  { usedIn, urlSlug, ownerArgs }: UploadOptions
): Promise<string> {
  if (
    !IMAGE_UPLOAD_TYPES.includes(file.type) ||
    file.size > MAX_IMAGE_UPLOAD_BYTES
  ) {
    throw new ImageUploadError(`Choose another image. ${IMAGE_UPLOAD_HINT}`);
  }
  if (!urlSlug) throw new ImageUploadError(UPLOAD_FAILED);

  const { requestAssetUpload: requested } = await GraphQLClient(
    requestAssetUpload,
    ownerArgs,
    { contentType: file.type, usedIn, name: urlSlug }
  );
  if (!requested.data) {
    throw new ImageUploadError(
      requested.errors?.nonFieldErrors?.[0] ?? UPLOAD_FAILED
    );
  }

  const { url, fields, asset } = requested.data;
  const form = new FormData();
  fields.forEach(({ name, value }) => form.append(name, value));
  // S3 ignores every field after the file, so it goes last.
  form.append('file', file);
  const response = await fetch(url, { method: 'POST', body: form });
  if (!response.ok) throw new ImageUploadError(UPLOAD_FAILED);

  const { confirmAssetUpload: confirmed } = await GraphQLClient(
    confirmAssetUpload,
    ownerArgs,
    { assetId: asset.id }
  );
  if (!confirmed.data?.url) {
    throw new ImageUploadError(
      confirmed.errors?.nonFieldErrors?.[0] ?? UPLOAD_FAILED
    );
  }
  return confirmed.data.url;
}
