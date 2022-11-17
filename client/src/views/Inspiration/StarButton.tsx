import { IconButton, IconButtonProps } from "@chakra-ui/react";
import React from "react";
import { FaRegStar, FaStar } from "react-icons/fa";

interface Props extends Omit<IconButtonProps, "icon"> {
  initialState: boolean;
  onOn?: () => Promise<boolean>;
  onOff?: () => Promise<boolean>;
}

export function StarButton(props: Props) {
  const { initialState, onOn, onOff, ...buttonProps } = props;

  const [on, setOn] = React.useState(initialState);
  const [loading, setLoading] = React.useState(false);

  return (
    <IconButton
      isLoading={loading}
      color={on ? "yellow.400" : "gray.400"}
      icon={on ? <FaStar /> : <FaRegStar />}
      onClick={async () => {
        const func = on ? onOff : onOn;
        setLoading(true);
        const result = await func?.();
        if (result === true) {
          setOn(!on);
        }
        setLoading(false);
      }}
      {...buttonProps}
    />
  );
}
