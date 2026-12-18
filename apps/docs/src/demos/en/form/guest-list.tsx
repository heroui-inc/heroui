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
          <Card.Title className="text-base">Design review</Card.Title>
          <Card.Description>Thursdays, 10:00–10:30 AM</Card.Description>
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
          <Label>Guest email</Label>
          <div className="flex flex-col gap-2 @sm:flex-row">
            <Input
              className="min-w-0 @sm:flex-1"
              placeholder="name@example.com"
              variant="secondary"
            />
            <Button className="w-full @sm:w-auto" type="submit">
              Add guest
            </Button>
          </div>
          <FieldError>{isDuplicate ? "This guest is already on the list." : undefined}</FieldError>
        </TextField>
      </Form>
      <TagGroup
        aria-label="Guests"
        onRemove={(keys) => setGuests(guests.filter((guest) => !keys.has(guest)))}
      >
        <TagGroup.List
          renderEmptyState={() => <span className="text-sm text-muted">No guests yet</span>}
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
