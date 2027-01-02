"use client";

import type {DOMRenderProps} from "../../utils/dom";
import type {SearchFieldVariants} from "@heroui/styles";
import type {ComponentPropsWithRef} from "react";

import {searchFieldVariants} from "@heroui/styles";
import React, {createContext, use} from "react";
import {Group as GroupPrimitive} from "react-aria-components/Group";
import {Input as InputPrimitive} from "react-aria-components/Input";
import {SearchField as SearchFieldPrimitive} from "react-aria-components/SearchField";

import {getElementChild} from "../../utils/children";
import {
  composeClonedSlotClassName,
  composeSlotClassName,
  useResolvedClassName,
} from "../../utils/compose";
import {useAutoFocus} from "../../utils/use-auto-focus";
import {CloseButton} from "../close-button";
import {IconSearch} from "../icons";

/* -------------------------------------------------------------------------------------------------
 * SearchField Context
 * -----------------------------------------------------------------------------------------------*/
type SearchFieldContext = {
  slots?: ReturnType<typeof searchFieldVariants>;
};

const SearchFieldContext = createContext<SearchFieldContext>({});

/* -------------------------------------------------------------------------------------------------
 * SearchField Root
 * -----------------------------------------------------------------------------------------------*/
interface SearchFieldRootProps
  extends ComponentPropsWithRef<typeof SearchFieldPrimitive>, SearchFieldVariants {}

const SearchFieldRoot = ({
  children,
  className,
  fullWidth,
  variant,
  ...props
}: SearchFieldRootProps) => {
  const slots = React.useMemo(
    () => searchFieldVariants({fullWidth, variant}),
    [fullWidth, variant],
  );
  const contextValue = React.useMemo(() => ({slots}), [slots]);

  return (
    <SearchFieldContext value={contextValue}>
      <SearchFieldPrimitive
        data-slot="search-field"
        {...props}
        className={useResolvedClassName(className, slots?.base())}
      >
        {children}
      </SearchFieldPrimitive>
    </SearchFieldContext>
  );
};

SearchFieldRoot.displayName = "HeroUI.SearchField";

/* -------------------------------------------------------------------------------------------------
 * SearchField Group
 * -----------------------------------------------------------------------------------------------*/
interface SearchFieldGroupProps extends ComponentPropsWithRef<typeof GroupPrimitive> {}

const SearchFieldGroup = ({children, className, ...props}: SearchFieldGroupProps) => {
  const {slots} = use(SearchFieldContext);

  return (
    <GroupPrimitive
      className={useResolvedClassName(className, slots?.group())}
      data-slot="search-field-group"
      {...props}
    >
      {children}
    </GroupPrimitive>
  );
};

SearchFieldGroup.displayName = "HeroUI.SearchField.Group";

/* -------------------------------------------------------------------------------------------------
 * SearchField Input
 * -----------------------------------------------------------------------------------------------*/
interface SearchFieldInputProps extends ComponentPropsWithRef<typeof InputPrimitive> {}

const SearchFieldInput = ({autoFocus, className, ref, ...props}: SearchFieldInputProps) => {
  const {slots} = use(SearchFieldContext);
  const inputRef = useAutoFocus(autoFocus, ref);

  return (
    <InputPrimitive
      ref={inputRef}
      className={useResolvedClassName(className, slots?.input())}
      data-slot="search-field-input"
      {...props}
    />
  );
};

SearchFieldInput.displayName = "HeroUI.SearchField.Input";

/* -------------------------------------------------------------------------------------------------
 * SearchField Search Icon
 * -----------------------------------------------------------------------------------------------*/
interface SearchFieldSearchIconProps<
  E extends keyof React.JSX.IntrinsicElements = "svg",
> extends DOMRenderProps<E, undefined> {
  children?: React.ReactNode;
  className?: string;
}

const SearchFieldSearchIcon = <E extends keyof React.JSX.IntrinsicElements = "svg">({
  children,
  className,
  ...props
}: SearchFieldSearchIconProps<E> &
  Omit<React.JSX.IntrinsicElements[E], keyof SearchFieldSearchIconProps<E>>) => {
  const {slots} = use(SearchFieldContext);

  const element = getElementChild<{
    className?: string;
    "data-slot"?: "search-field-search-icon";
  }>(children);

  if (element) {
    return React.cloneElement(element, {
      ...(props as any),
      className: composeClonedSlotClassName(slots?.searchIcon, element.props.className, className),
      "data-slot": "search-field-search-icon",
    });
  }

  return (
    <IconSearch
      className={composeSlotClassName(slots?.searchIcon, className)}
      data-slot="search-field-search-icon"
      {...(props as any)}
    />
  );
};

SearchFieldSearchIcon.displayName = "HeroUI.SearchField.SearchIcon";

/* -------------------------------------------------------------------------------------------------
 * SearchField Clear Button
 * -----------------------------------------------------------------------------------------------*/
interface SearchFieldClearButtonProps extends ComponentPropsWithRef<typeof CloseButton> {}

const SearchFieldClearButton = ({className, ...props}: SearchFieldClearButtonProps) => {
  const {slots} = use(SearchFieldContext);

  return (
    <CloseButton
      className={useResolvedClassName(className, slots?.clearButton())}
      data-slot="search-field-clear-button"
      slot="clear"
      {...props}
    />
  );
};

SearchFieldClearButton.displayName = "HeroUI.SearchField.ClearButton";

/* -------------------------------------------------------------------------------------------------
 * Exports
 * -----------------------------------------------------------------------------------------------*/
export {
  SearchFieldRoot,
  SearchFieldGroup,
  SearchFieldInput,
  SearchFieldSearchIcon,
  SearchFieldClearButton,
};

export type {
  SearchFieldRootProps,
  SearchFieldGroupProps,
  SearchFieldInputProps,
  SearchFieldSearchIconProps,
  SearchFieldClearButtonProps,
};
