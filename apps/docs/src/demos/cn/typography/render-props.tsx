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
        自定义渲染，保持 h1 元素
      </Typography>
      <Typography
        render={({children, ...domProps}) => (
          <p {...domProps} data-custom="paragraph">
            {children}
          </p>
        )}
      >
        render prop 可为元素添加属性或行为，同时保留 HeroUI 的 props 与样式。请返回与 type
        相匹配的元素，例如 type=&quot;h1&quot; 对应 h1，正文对应 p。
      </Typography>
    </div>
  );
};
