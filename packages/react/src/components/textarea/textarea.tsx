"use client";

import type {TextAreaVariants} from "@heroui/styles";
import type {ComponentPropsWithRef} from "react";

import {textAreaVariants} from "@heroui/styles";
import React, {use, useMemo} from "react";
import {TextArea as TextAreaPrimitive} from "react-aria-components/TextArea";

import {useAutoFocus, useResolvedClassName} from "../../utils";
import {TextFieldContext} from "../textfield";

/* -------------------------------------------------------------------------------------------------
 * TextArea Root
 * -----------------------------------------------------------------------------------------------*/
interface TextAreaRootProps
  extends ComponentPropsWithRef<typeof TextAreaPrimitive>, TextAreaVariants {}

const TextAreaRoot = ({
  autoFocus,
  className,
  fullWidth,
  ref,
  variant,
  ...rest
}: TextAreaRootProps) => {
  const textFieldContext = use(TextFieldContext);
  const resolvedVariant = variant ?? textFieldContext?.variant;
  const styles = useMemo(
    () => textAreaVariants({fullWidth, variant: resolvedVariant}),
    [fullWidth, resolvedVariant],
  );
  const resolvedClassName = useResolvedClassName(className, styles);
  const textAreaRef = useAutoFocus(autoFocus, ref);

  return (
    <TextAreaPrimitive
      ref={textAreaRef}
      className={resolvedClassName}
      data-slot="textarea"
      {...rest}
    />
  );
};

TextAreaRoot.displayName = "HeroUI.TextArea";

/* -------------------------------------------------------------------------------------------------
 * Exports
 * -----------------------------------------------------------------------------------------------*/
export {TextAreaRoot};

export type {TextAreaRootProps};
