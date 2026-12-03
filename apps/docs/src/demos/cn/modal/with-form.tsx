"use client";

import type {SyntheticEvent} from "react";

import {Envelope} from "@gravity-ui/icons";
import {
  Button,
  Form,
  Input,
  Label,
  Modal,
  Surface,
  TextField,
  useOverlayState,
} from "@heroui/react";

export function WithForm() {
  const state = useOverlayState();
  const handleSubmit = (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    state.close();
  };

  return (
    <Modal state={state}>
      <Button variant="secondary">打开联系表单</Button>
      <Modal.Backdrop>
        <Modal.Container placement="auto">
          <Modal.Dialog className="sm:max-w-md">
            <Modal.CloseTrigger />
            <Modal.Header>
              <Modal.Icon className="bg-accent-soft text-accent-soft-foreground">
                <Envelope className="size-5" />
              </Modal.Icon>
              <Modal.Heading>联系我们</Modal.Heading>
              <p className="mt-1.5 text-sm leading-5 text-muted">
                填写下方表单，我们会尽快回复。在移动端弹出键盘时，模态框会自动适配。
              </p>
            </Modal.Header>
            <Modal.Body className="p-6">
              <Surface variant="default">
                <Form className="flex flex-col gap-4" id="contact-form" onSubmit={handleSubmit}>
                  <TextField className="w-full" name="name" type="text">
                    <Label>姓名</Label>
                    <Input placeholder="输入你的姓名" />
                  </TextField>
                  <TextField className="w-full" name="email" type="email">
                    <Label>邮箱</Label>
                    <Input placeholder="输入你的邮箱" />
                  </TextField>
                  <TextField className="w-full" name="phone" type="tel">
                    <Label>电话</Label>
                    <Input placeholder="输入你的电话号码" />
                  </TextField>
                  <TextField className="w-full" name="company">
                    <Label>公司</Label>
                    <Input placeholder="输入公司名称" />
                  </TextField>
                  <TextField className="w-full" name="message">
                    <Label>留言</Label>
                    <Input placeholder="输入留言内容" />
                  </TextField>
                </Form>
              </Surface>
            </Modal.Body>
            <Modal.Footer>
              <Button slot="close" variant="secondary">
                取消
              </Button>
              <Button form="contact-form" type="submit">
                发送消息
              </Button>
            </Modal.Footer>
          </Modal.Dialog>
        </Modal.Container>
      </Modal.Backdrop>
    </Modal>
  );
}
