"use client";

import {Breadcrumbs} from "@heroui/react";

export function RenderFunction() {
  return (
    <Breadcrumbs render={(props) => <ol {...props} data-custom="foo" />}>
      <Breadcrumbs.Item>首页</Breadcrumbs.Item>
      <Breadcrumbs.Item>产品</Breadcrumbs.Item>
      <Breadcrumbs.Item>电子产品</Breadcrumbs.Item>
      <Breadcrumbs.Item>笔记本电脑</Breadcrumbs.Item>
    </Breadcrumbs>
  );
}
