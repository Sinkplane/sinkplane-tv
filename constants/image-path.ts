export interface ApiImage {
  readonly path?: string | null;
}

export function imagePath(image: ApiImage | null | undefined): string | undefined {
  const path = image?.path ?? '';
  return path === '' ? undefined : path;
}
