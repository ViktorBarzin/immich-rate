import type { ImmichAsset } from '@/types/immich'

// Test asset taken at `takenAt` (ISO), unrated and not a favourite unless overridden
export function makeAsset(
  id: string,
  takenAt: string = '2024-06-01T12:00:00.000Z',
  overrides: Partial<ImmichAsset> = {}
): ImmichAsset {
  return {
    id,
    deviceAssetId: `da-${id}`,
    ownerId: 'owner-1',
    deviceId: 'device-1',
    type: 'IMAGE',
    originalPath: `/photos/${id}.jpg`,
    originalFileName: `${id}.jpg`,
    fileCreatedAt: takenAt,
    fileModifiedAt: takenAt,
    localDateTime: takenAt,
    updatedAt: takenAt,
    isFavorite: false,
    isArchived: false,
    isTrashed: false,
    isOffline: false,
    hasMetadata: true,
    exifInfo: { rating: null },
    ...overrides,
  }
}

// ISO time `seconds` after 2024-06-01T12:00:00Z
export function at(seconds: number): string {
  return new Date(Date.UTC(2024, 5, 1, 12, 0, 0) + seconds * 1000).toISOString()
}
