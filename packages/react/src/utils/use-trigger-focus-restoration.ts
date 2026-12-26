import type {RefObject} from "react";

import {useCallback, useEffect, useRef, useState} from "react";

interface UseTriggerFocusRestorationOptions {
  defaultOpen?: boolean;
  isOpen?: boolean;
  onOpenChange?: (isOpen: boolean) => void;
  triggerRef: RefObject<HTMLButtonElement | null>;
}

/**
 * Restores focus to a picker trigger when its popover closes after keyboard
 * interaction inside the open overlay.
 *
 * Tracks the effective open state (supporting both controlled `isOpen` and
 * uncontrolled `defaultOpen`), cancels any pending `requestAnimationFrame` on
 * reopen or unmount, and resets cleanly between open/close cycles.
 */
export function useTriggerFocusRestoration({
  defaultOpen = false,
  isOpen: controlledIsOpen,
  onOpenChange,
  triggerRef,
}: UseTriggerFocusRestorationOptions) {
  const [internalIsOpen, setInternalIsOpen] = useState(defaultOpen);
  const shouldRestoreFocusToTriggerRef = useRef(false);
  const pendingFrameRef = useRef<number | null>(null);
  const isOpen = controlledIsOpen ?? internalIsOpen;

  const cancelPendingFocus = useCallback(() => {
    if (pendingFrameRef.current !== null && typeof window !== "undefined") {
      window.cancelAnimationFrame(pendingFrameRef.current);
      pendingFrameRef.current = null;
    }
  }, []);

  useEffect(() => {
    if (!isOpen) return;

    cancelPendingFocus();

    const handleGlobalKeyDown = (event: KeyboardEvent) => {
      if (!event.metaKey && !event.ctrlKey && !event.altKey) {
        shouldRestoreFocusToTriggerRef.current = true;
      }
    };

    window.addEventListener("keydown", handleGlobalKeyDown, true);

    return () => {
      window.removeEventListener("keydown", handleGlobalKeyDown, true);
    };
  }, [cancelPendingFocus, isOpen]);

  useEffect(() => cancelPendingFocus, [cancelPendingFocus]);

  const handleOpenChange = useCallback(
    (nextIsOpen: boolean) => {
      if (controlledIsOpen === undefined) {
        setInternalIsOpen(nextIsOpen);
      }

      if (nextIsOpen) {
        cancelPendingFocus();
      } else if (shouldRestoreFocusToTriggerRef.current && typeof window !== "undefined") {
        cancelPendingFocus();
        pendingFrameRef.current = window.requestAnimationFrame(() => {
          pendingFrameRef.current = null;
          triggerRef.current?.focus();
        });
      }

      shouldRestoreFocusToTriggerRef.current = false;
      onOpenChange?.(nextIsOpen);
    },
    [cancelPendingFocus, controlledIsOpen, onOpenChange, triggerRef],
  );

  return handleOpenChange;
}
