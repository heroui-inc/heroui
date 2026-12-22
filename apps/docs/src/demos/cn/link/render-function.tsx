"use client";

import {Link} from "@heroui/react";

export function RenderFunction() {
  return (
    <Link
      href="#"
      render={(props) =>
        "href" in props ? <a {...props} data-custom="foo" /> : <span {...props} data-custom="foo" />
      }
    >
      立即行动
      <Link.Icon />
    </Link>
  );
}
