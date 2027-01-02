import {ssrSmoke} from "@heroui/testing/helpers";

describe("ssrSmoke", () => {
  it("returns the server HTML when hydration succeeds", async () => {
    const {html} = await ssrSmoke(<p>Content</p>);

    expect(html).toBe("<p>Content</p>");
  });

  it("fails when the hydrated content differs", async () => {
    await expect(ssrSmoke(<p>Client</p>, {serverUi: <p>Server</p>})).rejects.toThrow(
      "to deeply equal []",
    );
  });

  it("fails when a hydrated attribute differs", async () => {
    await expect(
      ssrSmoke(<p className="client">Content</p>, {serverUi: <p className="server">Content</p>}),
    ).rejects.toThrow("to deeply equal []");
  });

  it("fails when a component throws only while hydrating", async () => {
    let hasThrown = false;

    const ThrowsOnce = () => {
      if (!hasThrown) {
        hasThrown = true;
        throw new Error("Failed while hydrating");
      }

      return <p>Content</p>;
    };

    await expect(ssrSmoke(<ThrowsOnce />, {serverUi: <p>Content</p>})).rejects.toThrow(
      "to deeply equal []",
    );
  });
});
