import type {ButtonProps} from "@heroui/react";
import type {VariantProps} from "tailwind-variants";

import {Button} from "@heroui/react";
import {tv} from "tailwind-variants";

const myButtonVariants = tv({
  base: "text-base font-semibold shadow-md text-shadow-lg data-[pending=true]:opacity-40",
  defaultVariants: {
    radius: "full",
    size: "md",
    variant: "primary",
  },
  variants: {
    radius: {
      full: "rounded-full",
      lg: "rounded-lg",
      md: "rounded-md",
      sm: "rounded-sm",
    },
    size: {
      lg: "h-12 px-8",
      md: "h-11 px-6",
      sm: "h-10 px-4",
      xl: "h-13 px-10",
    },
    variant: {
      primary: "text-white dark:bg-white/10 dark:text-white dark:hover:bg-white/15",
      // Empty values keep the Button's own styles
      secondary: "",
      tertiary: "",
    },
  },
});

type MyButtonVariants = VariantProps<typeof myButtonVariants>;
export type MyButtonProps = Omit<ButtonProps, "className" | "size" | "variant"> &
  MyButtonVariants & {className?: string};

function CustomButton({className, radius, size, variant, ...props}: MyButtonProps) {
  return (
    <Button
      className={myButtonVariants({className, radius, size, variant})}
      size={size === "xl" ? "lg" : size}
      variant={variant}
      {...props}
    />
  );
}

export function CustomVariants() {
  return <CustomButton>Custom Button</CustomButton>;
}
