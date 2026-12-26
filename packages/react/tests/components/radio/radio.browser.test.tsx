import {render} from "@heroui/testing/browser";
import {page, userEvent} from "vitest/browser";

import {Description} from "@/components/description";
import {Label} from "@/components/label";
import {Radio} from "@/components/radio";
import {RadioGroup} from "@/components/radio-group";

import "@/styles.css";

describe("Radio (browser)", () => {
  it("exposes the interactive cursor only over clickable content", async () => {
    await render(
      <div style={{width: 320}}>
        <RadioGroup aria-label="Plan">
          <Radio value="basic">
            <Radio.Content>
              <Radio.Control>
                <Radio.Indicator />
              </Radio.Control>
              <Label>Basic</Label>
            </Radio.Content>
          </Radio>
        </RadioGroup>
      </div>,
    );

    const radio = page.getByRole("radio", {name: "Basic"});
    const field = radio.element().closest<HTMLElement>('[data-slot="radio"]')!;
    const label = page.getByText("Basic");
    const {height, width} = field.getBoundingClientRect();

    await userEvent.click(field, {position: {x: width - 4, y: height / 2}});
    await expect.element(radio).not.toBeChecked();
    expect(getComputedStyle(field).cursor).not.toBe("pointer");

    expect(getComputedStyle(label.element()).cursor).toBe("pointer");
    await label.click();
    await expect.element(radio).toBeChecked();
  });

  it("supports a single disabled opacity for description and nested label", async () => {
    await render(
      <RadioGroup defaultValue="a">
        <Radio isDisabled value="a">
          <Radio.Content>
            <Radio.Control>
              <Radio.Indicator />
            </Radio.Control>
            <Label>Basic</Label>
          </Radio.Content>
          <Description>Includes the essentials.</Description>
        </Radio>
      </RadioGroup>,
    );

    const field = document.querySelector('[data-slot="radio"]')!;
    const label = document.querySelector('[data-slot="label"]')!;
    const description = document.querySelector('[data-slot="description"]')!;

    expect(getComputedStyle(field).opacity).toBe("0.5");
    expect(getComputedStyle(label).opacity).toBe("1");
    expect(getComputedStyle(description).opacity).toBe("1");
  });
});
