const revisions: Readonly<Record<string, string>> = import.meta.env.CHESS_ART_REVISIONS ?? {}

/** Keep public paths usable while a changed drawing or mesh gets a new browser cache key. */
export function chessArtUrl(path: string) {
  const digest = revisions[path]
  return digest ? path + '?v=' + digest : path
}
