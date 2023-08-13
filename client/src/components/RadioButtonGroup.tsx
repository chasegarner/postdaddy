import {
  Box,
  Button,
  ButtonGroup,
  ButtonGroupProps,
  ButtonOptions,
  ButtonProps,
  useColorModeValue,
  useId,
  useRadio,
  useRadioGroup,
  UseRadioProps,
} from "@chakra-ui/react";
import * as React from "react";

interface RadioButtonGroupProps<T>
  extends Omit<ButtonGroupProps, "onChange" | "variant" | "isAttached"> {
  name?: string;
  value?: T;
  defaultValue?: string;
  onChange?: (value: T) => void;
  fullWidth?: boolean;
}

export function RadioButtonGroup<T extends string>(
  props: RadioButtonGroupProps<T>,
) {
  const { children, name, defaultValue, value, onChange, fullWidth, ...rest } =
    props;
  const { getRootProps, getRadioProps } = useRadioGroup({
    name,
    defaultValue,
    value,
    onChange,
  });

  const buttons = React.useMemo(
    () =>
      React.Children.toArray(children)
        .filter<React.ReactElement<RadioButtonProps>>(
          (child): child is React.ReactElement => React.isValidElement(child),
        )
        .map((button, index, array) => {
          const isFirstItem = index === 0;
          const isLastItem = array.length === index + 1;

          const styleProps = {
            ...(isFirstItem && !isLastItem ? { borderRightRadius: 0 } : {}),
            ...(!isFirstItem && isLastItem ? { borderLeftRadius: 0 } : {}),
            ...(!isFirstItem && !isLastItem ? { borderRadius: 0 } : {}),
            ...(isLastItem ? {} : { mr: "-px" }),
          };

          return React.cloneElement(button, {
            ...styleProps,
            fullWidth,
            radioProps: getRadioProps({
              value: button.props.value,
              disabled: props.isDisabled || button.props.isDisabled,
            }),
          });
        }),
    [children, getRadioProps, props.isDisabled],
  );
  return (
    <ButtonGroup isAttached variant="outline" {...getRootProps(rest)}>
      {buttons}
    </ButtonGroup>
  );
}

interface RadioButtonProps extends ButtonProps {
  value: string;
  radioProps?: UseRadioProps;
  leftIcon?: ButtonOptions["leftIcon"];
  fullWidth?: boolean;
}

export function RadioButton(props: RadioButtonProps) {
  const { radioProps, fullWidth, ...rest } = props;
  const { getInputProps, getCheckboxProps, getLabelProps } =
    useRadio(radioProps);
  const id = useId(undefined, "radio-button");

  const inputProps = getInputProps();
  const checkboxProps = getCheckboxProps();
  const labelProps = getLabelProps();

  return (
    <Box
      as="label"
      cursor="pointer"
      {...labelProps}
      flex={fullWidth ? "1" : undefined}
      sx={{
        ".focus-visible + [data-focus]": {
          boxShadow: "outline",
          zIndex: 1,
        },
      }}
    >
      <input {...inputProps} aria-labelledby={id} />
      <Button
        _checked={{
          backgroundColor: useColorModeValue("gray.200", "gray.700"),
        }}
        _focus={{ boxShadow: "none" }}
        as="div"
        id={id}
        leftIcon={props.leftIcon}
        width="100%"
        {...checkboxProps}
        {...rest}
      />
    </Box>
  );
}
