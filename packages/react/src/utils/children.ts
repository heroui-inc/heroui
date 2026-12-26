import type {ReactElement, ReactNode} from "react";

import {Children, isValidElement} from "react";

export const pickChildren = <T = ReactNode>(
  children: T | undefined,
  targetChild: React.ElementType,
): [T | undefined, T[] | undefined] => {
  const target: T[] = [];

  const withoutTargetChildren = Children.map(children, (item) => {
    if (!isValidElement(item)) return item;
    if (item.type === targetChild) {
      target.push(item as T);

      return null;
    }

    return item;
  })?.filter(Boolean) as T;

  const targetChildren = target.length > 0 ? target : undefined;

  return [withoutTargetChildren, targetChildren];
};

/**
 * Returns the single element in `children`, or `null` when there is none.
 *
 * An element created in a server component can reach a client component as a lazy
 * reference, which `isValidElement` rejects. `Children.forEach` resolves it.
 */
export const getElementChild = <P = unknown>(children: unknown): ReactElement<P> | null => {
  let element: ReactElement<P> | null = null;

  if (Children.count(children) === 1) {
    Children.forEach(children, (child) => {
      if (isValidElement<P>(child)) element = child;
    });
  }

  return element;
};
