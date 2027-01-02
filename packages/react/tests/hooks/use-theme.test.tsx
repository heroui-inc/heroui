import {render, screen, setupUser} from "@heroui/testing/helpers";

import {useTheme} from "@/hooks/use-theme";

const root = document.documentElement;

const ThemeSwitcher = ({defaultTheme}: {defaultTheme?: string}) => {
  const {resolvedTheme, setTheme} = useTheme(defaultTheme);

  return (
    <>
      <p>Theme: {resolvedTheme}</p>
      <button type="button" onClick={() => setTheme("light")}>
        Light
      </button>
      <button type="button" onClick={() => setTheme("ocean")}>
        Ocean
      </button>
    </>
  );
};

describe("useTheme", () => {
  beforeEach(() => {
    localStorage.clear();
    root.removeAttribute("class");
    root.removeAttribute("data-theme");
  });

  afterAll(() => {
    localStorage.clear();
    root.removeAttribute("class");
    root.removeAttribute("data-theme");
  });

  it("supports switching themes and keeps unrelated classes", async () => {
    const user = setupUser();

    root.className = "app";
    render(<ThemeSwitcher defaultTheme="dark" />);

    expect(root.className).toBe("app dark");

    await user.click(screen.getByRole("button", {name: "Light"}));

    expect(screen.getByText("Theme: light")).toBeInTheDocument();
    expect(root.className).toBe("app light");
    expect(root).toHaveAttribute("data-theme", "light");
  });

  it("replaces the theme written in the HTML with the stored theme", () => {
    root.className = "app dark";
    root.setAttribute("data-theme", "dark");
    localStorage.setItem("heroui-theme", "light");

    render(<ThemeSwitcher />);

    expect(root.className).toBe("app light");
    expect(root).toHaveAttribute("data-theme", "light");
  });

  it("replaces a built-in theme class that has no data-theme next to it", () => {
    root.className = "dark";

    render(<ThemeSwitcher defaultTheme="light" />);

    expect(root.className).toBe("light");
  });

  it("supports replacing a custom theme written in the HTML", () => {
    root.className = "ocean";
    root.setAttribute("data-theme", "ocean");

    render(<ThemeSwitcher defaultTheme="light" />);

    expect(root.className).toBe("light");
  });
});
