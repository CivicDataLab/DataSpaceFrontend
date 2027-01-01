/** Why a picked file cannot be used, or undefined when it is fine. */
export function fileProblem(
  file: File,
  extensions: readonly string[],
  maxMegabytes: number
): string | undefined {
  const extension = file.name.split('.').pop()?.toLowerCase() ?? '';
  if (!file.name.includes('.') || !extensions.includes(extension)) {
    return `${file.name} is not a supported file type. Use ${extensions
      .map((type) => type.toUpperCase())
      .join(', ')}.`;
  }
  if (file.size > maxMegabytes * 1024 * 1024) {
    return `${file.name} is larger than the ${maxMegabytes}MB limit.`;
  }
  return undefined;
}

/** Tells two picked files apart, so a retry uploads again only when it changed. */
export function fileKey(file: File): string {
  return `${file.name}:${file.size}:${file.lastModified}`;
}
