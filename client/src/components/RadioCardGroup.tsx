import {
  Box,
  BoxProps,
  Circle,
  createIcon,
  Icon,
  Stack,
  StackProps,
  useId,
  useRadio,
  useRadioGroup,
  useStyleConfig,
} from "@chakra-ui/react";
import React from "react";

const RadioContext = React.createContext<
  | {
      getRadioProps: ReturnType<typeof useRadioGroup>["getRadioProps"];
    }
  | undefined
>(undefined);

interface RadioCardGroupProps<T> extends Omit<StackProps, "onChange"> {
  name?: string;
  value?: T;
  defaultValue?: string;
  onChange?: (value: T) => void;
}

export function RadioCardGroup<T extends string>(
  props: RadioCardGroupProps<T>,
) {
  const { children, name, defaultValue, value, onChange, ...rest } = props;
  const { getRootProps, getRadioProps } = useRadioGroup({
    name,
    defaultValue,
    value,
    onChange,
  });

  return (
    <RadioContext.Provider value={{ getRadioProps }}>
      <Stack {...getRootProps(rest)}>{children}</Stack>
    </RadioContext.Provider>
  );
}

interface RadioCardProps extends BoxProps {
  value: string;
}

export function RadioCard(props: RadioCardProps) {
  const context = React.useContext(RadioContext);

  if (!context) {
    throw new Error("RadioCard must be within RadioCardGroup");
  }

  const { getRadioProps } = context;
  const radioProps = getRadioProps({ value: props.value });

  const { children, ...rest } = props;
  const { getInputProps, getLabelProps, state } = useRadio(radioProps);
  const id = useId(undefined, "radio-button");

  const styles = useStyleConfig("RadioCard", props);
  const inputProps = getInputProps();
  const checkboxProps = getRadioProps();
  const labelProps = getLabelProps();
  return (
    <Box
      as="label"
      cursor="pointer"
      {...labelProps}
      sx={{
        ".focus-visible + [data-focus]": {
          boxShadow: "outline",
          zIndex: 1,
        },
      }}
    >
      <input {...inputProps} aria-labelledby={id} />
      <Box sx={styles} {...checkboxProps} {...rest}>
        <Stack direction="row">
          <Box flex="1">{children}</Box>
          {state.isChecked ? (
            <Circle bg="accent" size="4">
              <Icon as={CheckIcon} boxSize="2.5" color="inverted" />
            </Circle>
          ) : (
            <Circle borderWidth="2px" size="4" />
          )}
        </Stack>
      </Box>
    </Box>
  );
}

export const CheckIcon = createIcon({
  displayName: "CheckIcon",
  viewBox: "0 0 12 10",
  path: (
    <polyline
      fill="none"
      points="1.5 6 4.5 9 10.5 1"
      stroke="currentColor"
      strokeDasharray="16px"
      strokeWidth="2px"
    />
  ),
});
