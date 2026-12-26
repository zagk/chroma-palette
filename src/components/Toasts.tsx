import { useEffect, useRef } from 'react';
import { Check, Info, TriangleAlert } from 'lucide-react';

export type ToastTone = 'default' | 'success' | 'error';

export interface ToastItem {
  id: number;
  message: string;
  tone: ToastTone;
}

interface ToastsProps {
  toasts: ToastItem[];
}

/**
 * Toasts live inside a manual Popover so they render in the browser's top
 * layer — above native <dialog> modals — with no z-index gymnastics. The
 * popover is re-opened whenever the stack changes to guarantee it sits on top.
 */
export function Toasts({ toasts }: ToastsProps) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const node = ref.current;
    if (!node || typeof node.showPopover !== 'function') return;
    try {
      const isOpen = node.matches(':popover-open');
      if (toasts.length > 0) {
        if (isOpen) node.hidePopover();
        node.showPopover();
      } else if (isOpen) {
        node.hidePopover();
      }
    } catch {
      // If the Popover API is unavailable, the viewport falls back to fixed positioning.
    }
  }, [toasts]);

  return (
    <div ref={ref} popover="manual" className="toast-viewport" role="status" aria-live="polite">
      {toasts.map((toast) => (
        <div key={toast.id} className={`toast toast--${toast.tone}`}>
          <span className="toast__icon" aria-hidden="true">
            {toast.tone === 'success' ? (
              <Check size={15} strokeWidth={2.6} />
            ) : toast.tone === 'error' ? (
              <TriangleAlert size={15} strokeWidth={2.4} />
            ) : (
              <Info size={15} strokeWidth={2.4} />
            )}
          </span>
          <span>{toast.message}</span>
        </div>
      ))}
    </div>
  );
}
