"use client";

import type {Ref} from "react";

import {useEffect, useRef} from "react";
import {useObjectRef} from "react-aria/useObjectRef";

/**
 * Focuses the element once after mount when `autoFocus` is set, and returns the ref
 * to attach to it (merged with `forwardedRef`).
 *
 * Pass `autoFocus` here instead of to the native element. React runs native
 * `autoFocus` during commit, before React Aria's `FocusScope` registers a newly
 * mounted (portaled) dialog. Inside a nested Modal, the parent dialog's focus
 * containment then pulls focus back out. A passive effect runs after the scope
 * registers and before `useDialog` focuses the dialog, matching React Aria's
 * `useFocusable` (used by `TextField autoFocus`).
 */
export const useAutoFocus = <T extends HTMLElement>(
  autoFocus: boolean | undefined,
  forwardedRef?: Ref<T>,
) => {
  const ref = useObjectRef(forwardedRef);
  const autoFocusRef = useRef(autoFocus);

  useEffect(() => {
    if (autoFocusRef.current && ref.current?.isConnected) ref.current.focus();
    autoFocusRef.current = false;
  }, [ref]);

  return ref;
};
