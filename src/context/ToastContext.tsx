import React, {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
} from 'react';

export type ToastTone = 'success' | 'warning' | 'info' | 'danger';

export interface ToastInput {
  message: string;
  detail?: string;
  tone?: ToastTone;
  undoLabel?: string;
  onUndo?: () => void;
  durationMs?: number;
}

export interface ToastItem extends ToastInput {
  id: string;
  tone: ToastTone;
  durationMs: number;
  createdAt: number;
}

interface ToastContextValue {
  toasts: ToastItem[];
  showToast: (input: ToastInput) => string;
  dismissToast: (id: string) => void;
  triggerUndo: (id: string) => void;
}

const ToastContext = createContext<ToastContextValue>({
  toasts: [],
  showToast: () => '',
  dismissToast: () => {},
  triggerUndo: () => {},
});

const MAX_TOASTS = 3;

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const seqRef = useRef(0);
  const usedUndoIdsRef = useRef<Set<string>>(new Set());

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
    usedUndoIdsRef.current.delete(id);
  }, []);

  const showToast = useCallback((input: ToastInput) => {
    seqRef.current += 1;
    const id = `toast_${seqRef.current}_${Date.now().toString(36)}`;
    const defaultDuration = input.onUndo ? 5500 : 3400;
    const nextToast: ToastItem = {
      ...input,
      id,
      tone: input.tone ?? 'info',
      durationMs: input.durationMs ?? defaultDuration,
      createdAt: Date.now(),
    };
    setToasts((prev) => [nextToast, ...prev].slice(0, MAX_TOASTS));
    return id;
  }, []);

  const triggerUndo = useCallback(
    (id: string) => {
      if (usedUndoIdsRef.current.has(id)) return;
      usedUndoIdsRef.current.add(id);

      let callback: (() => void) | undefined;
      setToasts((prev) => {
        const match = prev.find((t) => t.id === id);
        callback = match?.onUndo;
        return prev.filter((t) => t.id !== id);
      });

      if (callback) {
        callback();
      }
    },
    []
  );

  const value = useMemo(
    () => ({ toasts, showToast, dismissToast, triggerUndo }),
    [toasts, showToast, dismissToast, triggerUndo]
  );

  return (
    <ToastContext.Provider value={value}>{children}</ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  return useContext(ToastContext);
}
