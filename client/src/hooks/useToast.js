import { useContext } from 'react';
import { ToastContext } from '../context/contexts';

/** Returns { success(message), error(message) } to show a short notification. */
export function useToast() {
  const value = useContext(ToastContext);
  if (!value) throw new Error('useToast must be used inside <ToastProvider>');
  return value;
}
