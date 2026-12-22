import type {ReactElement, ReactNode} from "react";

import {lazy} from "react";

/**
 * Mimics an element passed from a server component: React can hand it to client
 * components as an already loaded lazy reference instead of a plain element.
 */
export const serverElement = (element: ReactElement): ReactNode => {
  const loaded = {
    then: (resolve: (module: {default: ReactElement}) => void) => resolve({default: element}),
  };

  return lazy(() => loaded as unknown as Promise<{default: any}>) as unknown as ReactNode;
};
