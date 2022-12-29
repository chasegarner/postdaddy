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
import { useUserInfo } from "../context/UserInfoContext";

interface Props {
  children: React.ReactElement;
}

export function ColorModePopover(props: Props) {
  const userInfo = useUserInfo();

  const initialColorMode =
    userInfo.state.userInfo.settings?.color_mode ?? "system";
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
