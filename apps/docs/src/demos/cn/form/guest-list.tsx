"use client";

import {Calendar} from "@gravity-ui/icons";
import {
  Button,
  Card,
  FieldError,
  Form,
  Input,
  Label,
  Tag,
  TagGroup,
  TextField,
} from "@heroui/react";
import {useState} from "react";

export function GuestList() {
  const [guests, setGuests] = useState(["alex@example.com", "lee@example.com"]);
  const [email, setEmail] = useState("");
  const isDuplicate = guests.includes(email.toLowerCase());

  return (
    <Card className="@container w-full max-w-lg gap-4 p-5">
      <Card.Header className="flex-row items-center gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent-soft-foreground">
          <Calendar aria-hidden className="size-5" />
        </span>
        <div>
          <Card.Title className="text-base">设计评审</Card.Title>
          <Card.Description>每周四，上午 10:00–10:30</Card.Description>
        </div>
      </Card.Header>
      <Form
        onSubmit={(event) => {
          event.preventDefault();

          if (isDuplicate) return;

          setGuests([...guests, email.toLowerCase()]);
          setEmail("");
        }}
      >
        <TextField
          isRequired
          isInvalid={isDuplicate || undefined}
          name="email"
          type="email"
          value={email}
          onChange={setEmail}
        >
          <Label>参会者邮箱</Label>
          <div className="flex flex-col gap-2 @sm:flex-row">
            <Input
              className="min-w-0 @sm:flex-1"
              placeholder="name@example.com"
              variant="secondary"
            />
            <Button className="w-full @sm:w-auto" type="submit">
              添加参会者
            </Button>
          </div>
          <FieldError>{isDuplicate ? "这位参会者已在列表中。" : undefined}</FieldError>
        </TextField>
      </Form>
      <TagGroup
        aria-label="参会者"
        onRemove={(keys) => setGuests(guests.filter((guest) => !keys.has(guest)))}
      >
        <TagGroup.List
          renderEmptyState={() => <span className="text-sm text-muted">暂无参会者</span>}
        >
          {guests.map((guest) => (
            <Tag key={guest} className="max-w-full" id={guest} textValue={guest}>
              <span className="truncate">{guest}</span>
            </Tag>
          ))}
        </TagGroup.List>
      </TagGroup>
    </Card>
  );
}
