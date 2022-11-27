import {
  IconButton,
  Input,
  InputGroup,
  InputProps,
  InputRightElement,
} from "@chakra-ui/react";
import React from "react";
import { FaRegEye, FaRegEyeSlash } from "react-icons/fa";

interface Props extends Omit<InputProps, "type"> {}

export function PasswordInput(props: Props) {
  const [show, setShow] = React.useState(false);
  const handleClick = () => setShow(!show);

  const { size, ...inputProps } = props;

  return (
    <InputGroup size={size}>
      <Input
        pr="4.5rem"
        type={show ? "text" : "password"}
        size={size}
        {...inputProps}
      />
      <InputRightElement width="4.5rem">
        <IconButton
          variant={"ghost"}
          aria-label={show ? "Hide password" : "Show password"}
          icon={show ? <FaRegEyeSlash /> : <FaRegEye />}
          h="1.75rem"
          size="lg"
          onClick={handleClick}
        />
      </InputRightElement>
    </InputGroup>
  );
}
