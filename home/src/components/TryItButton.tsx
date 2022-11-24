import { Button, ButtonProps } from "@chakra-ui/react";
import { Link } from "gatsby";
import React from "react";
import { getLoggedIn } from "../utils";

interface Props extends ButtonProps {}

export function TryItButton(props: Props) {
  const loggedIn = getLoggedIn();
  return (
    <Button as={Link} to="/sign-up" colorScheme={"blue"} {...props}>
      {loggedIn ? "Go to Dashboard" : "Try for Free"}
    </Button>
  );
}
