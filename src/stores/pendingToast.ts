let _pendingToast: string | null = null;

export function setPendingToast(message: string): void {
  _pendingToast = message;
}

export function consumePendingToast(): string | null {
  const val = _pendingToast;
  _pendingToast = null;
  return val;
}
