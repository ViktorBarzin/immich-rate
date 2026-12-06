export interface ImmichAsset {
  id: string
  deviceAssetId: string
  ownerId: string
  deviceId: string
  type: 'IMAGE' | 'VIDEO' | 'AUDIO' | 'OTHER'
  originalPath: string
  originalFileName: string
  originalMimeType?: string
  thumbhash?: string
  // Capture time (UTC) once Immich has read the metadata; the queue sorts and groups by it
  fileCreatedAt: string
  fileModifiedAt: string
  localDateTime: string
  updatedAt: string
  isFavorite: boolean
  isArchived: boolean
  isTrashed: boolean
  isOffline: boolean
  hasMetadata: boolean
  duration?: string | number | null
  // Only in search results with withExif: true
  exifInfo?: {
    city?: string | null
    country?: string | null
    dateTimeOriginal?: string | null
    description?: string | null
    exifImageHeight?: number | null
    exifImageWidth?: number | null
    make?: string | null
    model?: string | null
    // 1-5 stars, -1 rejected, null unrated
    rating?: number | null
  }
}

export interface ImmichConfig {
  serverUrl: string
  apiKey: string
  userName?: string
}

export interface ImmichAlbum {
  id: string
  albumName: string
  assetCount?: number
  createdAt?: string
  updatedAt?: string
  albumThumbnailAssetId?: string
}

export interface ImmichPerson {
  id: string
  name: string
  isHidden?: boolean
  isFavorite?: boolean
}

// GET /people
export interface PeopleResponse {
  people?: ImmichPerson[]
  hasNextPage?: boolean
  total?: number
}

export type AssetVisibility = 'archive' | 'timeline' | 'hidden' | 'locked'

// SearchFilter of POST /search/metadata (Immich v3.2+), only the fields this app uses
export interface DateFilter {
  gt?: string
  gte?: string
  lt?: string
  lte?: string
}

export interface SearchFilter {
  rating?: { eq: number | null }
  isFavorite?: { eq: boolean }
  type?: { eq: 'IMAGE' }
  albumIds?: { any: string[] }
  personIds?: { any: string[] }
  tagIds?: { any: string[] } | { none: string[] }
  takenAt?: DateFilter
}

export interface MetadataSearchRequest {
  filter?: SearchFilter
  orderBy?: { field: 'fileCreatedAt'; direction: 'asc' | 'desc' }
  size?: number
  withExif?: boolean
}

export interface MetadataSearchResponse {
  assets?: {
    count?: number
    items?: ImmichAsset[]
    nextCursor?: string | null
  }
}

// A tag; value is the full path, such as "Immich Rate/Rejected"
export interface ImmichTag {
  id: string
  name: string
  value: string
  parentId?: string
}

// PUT /assets (bulk update): rating 1-5 or null for unrated. Rejects are a tag (lib/actions.ts).
export interface RatingWrite {
  ids: string[]
  rating: number | null
  isFavorite: boolean
}
