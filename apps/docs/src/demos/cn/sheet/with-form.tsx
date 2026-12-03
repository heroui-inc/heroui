"use client";

import type {SyntheticEvent} from "react";

import {Button, Form, Input, Label, Sheet, TextField, useOverlayState} from "@heroui/react";

export function WithForm() {
  const state = useOverlayState();
  const handleSubmit = (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    state.close();
  };

  return (
    <Sheet isOpen={state.isOpen} placement="right" onOpenChange={state.setOpen}>
      <Sheet.Trigger>
        <Button variant="secondary">编辑个人资料</Button>
      </Sheet.Trigger>
      <Sheet.Backdrop>
        <Sheet.Content className="w-[400px]">
          <Sheet.Dialog>
            <Sheet.CloseTrigger aria-label="关闭面板" />
            <Sheet.Header>
              <Sheet.Heading>编辑个人资料</Sheet.Heading>
            </Sheet.Header>
            <Sheet.Body>
              <Form className="flex flex-col gap-4" id="profile-form" onSubmit={handleSubmit}>
                <TextField className="w-full" name="name" type="text">
                  <Label>姓名</Label>
                  <Input placeholder="输入姓名" variant="secondary" />
                </TextField>
                <TextField className="w-full" name="email" type="email">
                  <Label>邮箱</Label>
                  <Input placeholder="输入邮箱" variant="secondary" />
                </TextField>
                <TextField className="w-full" name="bio">
                  <Label>个人简介</Label>
                  <Input placeholder="介绍一下自己" variant="secondary" />
                </TextField>
              </Form>
            </Sheet.Body>
            <Sheet.Footer>
              <Sheet.Close>
                <Button variant="secondary">取消</Button>
              </Sheet.Close>
              <Button form="profile-form" type="submit">
                保存更改
              </Button>
            </Sheet.Footer>
          </Sheet.Dialog>
        </Sheet.Content>
      </Sheet.Backdrop>
    </Sheet>
  );
}
