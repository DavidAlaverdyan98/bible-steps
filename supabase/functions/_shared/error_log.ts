/** R26: exception messages, details and even arbitrary codes may contain user data. */
export function safeErrorCategory(error: unknown): string {
  if (error !== null && typeof error === 'object' && 'code' in error) {
    switch (error.code) {
      case '23503':
      case '23505':
      case '23514':
        return 'db_constraint';
      case '40001':
      case '40P01':
        return 'db_conflict';
      case '57014':
        return 'db_cancelled';
    }
  }
  if (error instanceof Error) {
    if (/^expo_http_[45]\d{2}$/.test(error.message)) return 'provider_http';
    if (error.message === 'expo_ticket_count') return 'provider_ticket_count';
    if (error.name === 'TimeoutError') return 'timeout';
  }
  return 'unknown';
}
