/**
 * Google Drive backup (free — the user's own Drive).
 *
 * Only the ENCRYPTED backup file is uploaded (same backup-PIN encryption
 * as file export). Sign-in uses Google Identity Services in the browser;
 * the access token lives in memory only for the session. Scope is
 * drive.file (least privilege — the app can only see files it creates).
 *
 * Owner setup (one time, free): Google Cloud Console → new project →
 * enable "Google Drive API" → OAuth consent screen → Credentials →
 * OAuth client ID (Web application) → authorized JavaScript origins:
 * https://asantechpvt-eng.github.io and http://localhost:5173 →
 * paste the client ID into GOOGLE_CLIENT_ID below.
 */

/** Paste the Google OAuth Web Client ID here. Empty = Drive backup not set up. */
export const GOOGLE_CLIENT_ID = ''

export const DRIVE_FOLDER_NAME = 'Asaan Hisab Backups'
const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.file'
const GIS_SRC = 'https://accounts.google.com/gsi/client'

export function driveConfigured(): boolean {
  return GOOGLE_CLIENT_ID.trim().length > 0
}

export function backupFileName(date: Date = new Date()): string {
  const y = date.getFullYear()
  const m = `${date.getMonth() + 1}`.padStart(2, '0')
  const d = `${date.getDate()}`.padStart(2, '0')
  return `asaan-hisab-backup-${y}-${m}-${d}.json`
}

// ---------------------------------------------------------------------------
// Request shapes (pure — unit-tested with a mock fetch)
// ---------------------------------------------------------------------------

export interface DriveFileMeta {
  id: string
  name: string
  createdTime?: string
}

export function buildListQuery(folderId: string): string {
  return `'${folderId}' in parents and name contains 'asaan-hisab-backup' and trashed = false`
}

export function buildFolderQuery(): string {
  return `name = '${DRIVE_FOLDER_NAME}' and mimeType = 'application/vnd.google-apps.folder' and trashed = false`
}

/** Multipart upload body: JSON metadata part + file content part. */
export function buildUploadBody(fileName: string, content: string, folderId: string, boundary: string): string {
  const metadata = JSON.stringify({ name: fileName, parents: [folderId], mimeType: 'application/json' })
  return [
    `--${boundary}`,
    'Content-Type: application/json; charset=UTF-8',
    '',
    metadata,
    `--${boundary}`,
    'Content-Type: application/json',
    '',
    content,
    `--${boundary}--`,
    '',
  ].join('\r\n')
}

// ---------------------------------------------------------------------------
// Drive REST calls (token passed in; fetch injectable for tests)
// ---------------------------------------------------------------------------

type FetchFn = typeof fetch

async function driveFetch(fetchFn: FetchFn, token: string, url: string, init: RequestInit = {}): Promise<Response> {
  const res = await fetchFn(url, {
    ...init,
    headers: { Authorization: `Bearer ${token}`, ...(init.headers ?? {}) },
  })
  if (!res.ok) throw new Error(`Google Drive request failed (${res.status}). Please check your internet and try again.`)
  return res
}

export async function findOrCreateFolder(token: string, fetchFn: FetchFn = fetch): Promise<string> {
  const q = encodeURIComponent(buildFolderQuery())
  const listRes = await driveFetch(fetchFn, token, `https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id,name)`)
  const list = (await listRes.json()) as { files?: DriveFileMeta[] }
  if (list.files && list.files.length > 0) return list.files[0].id
  const createRes = await driveFetch(fetchFn, token, 'https://www.googleapis.com/drive/v3/files', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: DRIVE_FOLDER_NAME, mimeType: 'application/vnd.google-apps.folder' }),
  })
  const created = (await createRes.json()) as DriveFileMeta
  return created.id
}

export async function uploadBackup(token: string, fileName: string, content: string, fetchFn: FetchFn = fetch): Promise<DriveFileMeta> {
  const folderId = await findOrCreateFolder(token, fetchFn)
  const boundary = `asaan-hisab-${Date.now()}`
  const res = await driveFetch(fetchFn, token, 'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,createdTime', {
    method: 'POST',
    headers: { 'Content-Type': `multipart/related; boundary=${boundary}` },
    body: buildUploadBody(fileName, content, folderId, boundary),
  })
  return (await res.json()) as DriveFileMeta
}

export async function listBackups(token: string, fetchFn: FetchFn = fetch): Promise<DriveFileMeta[]> {
  const folderId = await findOrCreateFolder(token, fetchFn)
  const q = encodeURIComponent(buildListQuery(folderId))
  const res = await driveFetch(fetchFn, token, `https://www.googleapis.com/drive/v3/files?q=${q}&orderBy=createdTime desc&fields=files(id,name,createdTime)&pageSize=20`)
  const data = (await res.json()) as { files?: DriveFileMeta[] }
  return data.files ?? []
}

export async function downloadBackup(token: string, fileId: string, fetchFn: FetchFn = fetch): Promise<string> {
  const res = await driveFetch(fetchFn, token, `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media`)
  return res.text()
}

// ---------------------------------------------------------------------------
// Google sign-in (GIS token flow — browser only, token kept in memory)
// ---------------------------------------------------------------------------

interface GisTokenResponse {
  access_token?: string
  error?: string
}

interface GisTokenClient {
  requestAccessToken: (opts?: { prompt?: string }) => void
}

declare global {
  interface Window {
    google?: {
      accounts?: {
        oauth2?: {
          initTokenClient: (config: {
            client_id: string
            scope: string
            callback: (resp: GisTokenResponse) => void
            error_callback?: (err: unknown) => void
          }) => GisTokenClient
        }
      }
    }
  }
}

let gisPromise: Promise<void> | null = null

function loadGis(): Promise<void> {
  if (typeof window === 'undefined') return Promise.reject(new Error('Google sign-in works in the browser only.'))
  if (window.google?.accounts?.oauth2) return Promise.resolve()
  if (!gisPromise) {
    gisPromise = new Promise((resolve, reject) => {
      const script = document.createElement('script')
      script.src = GIS_SRC
      script.async = true
      script.onload = () => resolve()
      script.onerror = () => reject(new Error('Could not load Google sign-in. Please check your internet.'))
      document.head.appendChild(script)
    })
  }
  return gisPromise
}

/** Open the Google sign-in popup and return an access token (memory only). */
export async function requestDriveToken(): Promise<string> {
  if (!driveConfigured()) throw new Error('Google Drive backup is not set up yet.')
  await loadGis()
  const oauth2 = window.google?.accounts?.oauth2
  if (!oauth2) throw new Error('Google sign-in could not start. Please try again.')
  return new Promise((resolve, reject) => {
    const client = oauth2.initTokenClient({
      client_id: GOOGLE_CLIENT_ID,
      scope: DRIVE_SCOPE,
      callback: (resp) => {
        if (resp.access_token) resolve(resp.access_token)
        else reject(new Error('Google sign-in was cancelled.'))
      },
      error_callback: () => reject(new Error('Google sign-in was cancelled.')),
    })
    client.requestAccessToken()
  })
}
