import {
  Popover,
  PopoverBody,
  PopoverContent,
  PopoverTrigger,
  Portal,
  Radio,
  RadioGroup,
  Stack,
} from "@chakra-ui/react";
import React from "react";
import { useApplicationContext } from "../context/UserInfoContext";

interface Props {
  children: React.ReactElement;
}

export function ColorModePopover(props: Props) {
  const settings = useApplicationContext().user.settings;

  const initialColorMode = settings.color_mode;
  const [colorMode, setColorMode] = React.useState(initialColorMode);

  return (
    <Popover placement="right">
      <PopoverTrigger>
        <span>{props.children}</span>
      </PopoverTrigger>
      <Portal>
        <PopoverContent>
          <PopoverBody>
            <RadioGroup value={initialColorMode}>
              <Stack>
                <Radio value="system">System</Radio>
                <Radio value="light">Light</Radio>
                <Radio value="dark">Dark</Radio>
              </Stack>
            </RadioGroup>
          </PopoverBody>
        </PopoverContent>
      </Portal>
    </Popover>
  );
}
