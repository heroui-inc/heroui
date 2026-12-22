"use client";

import {Typography} from "@heroui/react";

export const RenderProps = () => {
  return (
    <div className="flex max-w-xl flex-col gap-4">
      <Typography
        type="h1"
        render={({children, ...domProps}) => (
          <h1 {...domProps} data-custom="heading">
            {children}
          </h1>
        )}
      >
        Custom render, same h1 element
      </Typography>
      <Typography
        render={({children, ...domProps}) => (
          <p {...domProps} data-custom="paragraph">
            {children}
          </p>
        )}
      >
        The render prop can add attributes or behavior to the element while preserving HeroUI props
        and styles. Return the element that matches the type, such as h1 for type=&quot;h1&quot; and
        p for body text.
      </Typography>
    </div>
  );
};
