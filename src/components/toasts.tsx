import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { CircleAlert, CircleCheck, Gamepad2, X } from "lucide-react";
import { cn } from "cn";

export type ToastTone = "success" | "error" | "device";
export type Toast = { id: number; tone: ToastTone; text: ReactNode };

export function useToasts() {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const next = useRef(0);
  const timers = useRef(new Map<number, ReturnType<typeof setTimeout>>());

  const dismiss = useCallback((id: number) => {
    setToasts((items) => items.filter((item) => item.id !== id));
    clearTimeout(timers.current.get(id));
    timers.current.delete(id);
  }, []);

  const push = useCallback(
    (tone: ToastTone, text: ReactNode) => {
      const id = ++next.current;
      setToasts((items) => [...items.slice(-3), { id, tone, text }]);
      timers.current.set(
        id,
        setTimeout(() => dismiss(id), tone === "error" ? 7000 : 3500),
      );
    },
    [dismiss],
  );

  useEffect(() => {
    const pending = timers.current;
    return () => pending.forEach((timer) => clearTimeout(timer));
  }, []);

  return { toasts, push, dismiss };
}

export function Toasts({
  toasts,
  onDismiss,
}: {
  toasts: Toast[];
  onDismiss: (id: number) => void;
}) {
  return (
    <div className="pointer-events-none fixed top-16 right-4 z-50 flex w-[22rem] flex-col gap-2">
      {toasts.map((toast) => (
        <div
          key={toast.id}
          role={toast.tone === "error" ? "alert" : "status"}
          className={cn(
            "pointer-events-auto flex items-start gap-3 rounded-xl border bg-popover/95 px-3.5 py-3 text-sm shadow-[0_18px_50px_-12px_rgba(0,0,0,.7)] backdrop-blur-xl duration-300 animate-in fade-in-0 slide-in-from-top-2",
            toast.tone === "error"
              ? "border-destructive/40"
              : "border-border/80",
          )}
        >
          <span
            className={cn(
              "mt-0.5 shrink-0",
              toast.tone === "success" && "text-success",
              toast.tone === "error" && "text-destructive",
              toast.tone === "device" && "text-[oklch(0.8_0.12_225)]",
            )}
          >
            {toast.tone === "success" ? (
              <CircleCheck className="size-4" />
            ) : toast.tone === "error" ? (
              <CircleAlert className="size-4" />
            ) : (
              <Gamepad2 className="size-4" />
            )}
          </span>
          <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
            {toast.text}
          </span>
          <button
            type="button"
            aria-label="Dismiss notification"
            onClick={() => onDismiss(toast.id)}
            className="-mr-1 grid size-5 shrink-0 place-items-center rounded text-muted-foreground hover:text-foreground"
          >
            <X className="size-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
}
