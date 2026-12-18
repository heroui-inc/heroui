"use client";

import {Clock, Envelope, MapPin} from "@gravity-ui/icons";
import {
  Avatar,
  Button,
  Card,
  FieldError,
  Form,
  InputGroup,
  Label,
  Tag,
  TagGroup,
  TextField,
} from "@heroui/react";
import {useState} from "react";

const portraits = new Map([
  ["alex@example.com", "https://heroui-assets.nyc3.cdn.digitaloceanspaces.com/avatars/blue.jpg"],
  ["lee@example.com", "https://heroui-assets.nyc3.cdn.digitaloceanspaces.com/avatars/purple.jpg"],
]);

export function GuestList() {
  const [guests, setGuests] = useState([...portraits.keys()]);
  const [email, setEmail] = useState("");
  const address = email.trim().toLowerCase();
  const isDuplicate = guests.includes(address);

  return (
    <Card className="@container w-full max-w-lg gap-0 p-2">
      <div className="relative">
        <img
          alt=""
          className="aspect-3/1 w-full rounded-2xl object-cover"
          height={432}
          src="/images/design-by-the-bay.webp"
          width={1296}
        />
        <time
          className="absolute start-3 top-3 flex size-12 flex-col items-center justify-center rounded-xl bg-white/90 text-black shadow-sm backdrop-blur-md"
          dateTime="06-18"
        >
          <span className="text-xs font-semibold text-red-700">6月</span>
          <span className="text-xl leading-5 font-semibold tracking-tight">18</span>
        </time>
      </div>
      <div className="flex flex-col gap-5 px-3 pt-4 pb-3">
        <Card.Header className="gap-1">
          <Card.Title className="text-2xl leading-7 tracking-tight">Design by the Bay</Card.Title>
          <Card.Description className="flex flex-wrap gap-x-4 gap-y-1">
            <span className="flex items-center gap-1.5">
              <Clock aria-hidden /> 18:00–20:00
            </span>
            <span className="flex items-center gap-1.5">
              <MapPin aria-hidden /> 旧金山 Fort Mason
            </span>
          </Card.Description>
        </Card.Header>
        <TagGroup
          className="gap-2"
          onRemove={(keys) => setGuests(guests.filter((guest) => !keys.has(guest)))}
        >
          <Label>
            参会者 <span className="font-normal text-muted">({guests.length})</span>
          </Label>
          <TagGroup.List
            className="gap-2"
            renderEmptyState={() => <span className="text-sm text-muted">暂无参会者</span>}
          >
            {guests.map((guest) => (
              <Tag
                key={guest}
                className="max-w-full gap-1.5 rounded-full bg-surface-secondary ps-1 pe-2.5"
                id={guest}
                textValue={guest}
              >
                <Avatar aria-hidden className="size-6">
                  <Avatar.Image alt="" src={portraits.get(guest)} />
                  <Avatar.Fallback className="text-xs">
                    {guest.charAt(0).toUpperCase()}
                  </Avatar.Fallback>
                </Avatar>
                <span className="truncate">{guest}</span>
              </Tag>
            ))}
          </TagGroup.List>
        </TagGroup>
        <Form
          onSubmit={(event) => {
            event.preventDefault();

            if (!address || isDuplicate) return;

            setGuests([...guests, address]);
            event.currentTarget.reset();
          }}
        >
          <TextField
            isRequired
            aria-label="参会者邮箱"
            isInvalid={isDuplicate || undefined}
            name="email"
            type="email"
            value={email}
            onChange={setEmail}
          >
            <div className="flex flex-col gap-2 @sm:flex-row">
              <InputGroup className="min-w-0 @sm:flex-1" variant="secondary">
                <InputGroup.Prefix>
                  <Envelope aria-hidden className="text-muted" />
                </InputGroup.Prefix>
                <InputGroup.Input placeholder="电子邮箱" />
              </InputGroup>
              <Button
                className="w-full bg-foreground text-background data-[hovered=true]:bg-foreground/85 @sm:w-auto"
                type="submit"
              >
                添加参会者
              </Button>
            </div>
            <FieldError className="text-danger-soft-foreground">
              {isDuplicate ? "这位参会者已在列表中。" : undefined}
            </FieldError>
          </TextField>
        </Form>
      </div>
    </Card>
  );
}
