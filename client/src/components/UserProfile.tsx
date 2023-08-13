import { Avatar, Box, HStack, Text } from "@chakra-ui/react";
import * as React from "react";

interface UserProfileProps {
  name: string;
  image: string;
  email: string;
}

export function UserProfile(props: UserProfileProps) {
  const { name, image, email } = props;
  return (
    <HStack ps="2" spacing="3">
      <Avatar boxSize="10" name={name} src={image} />
      <Box>
        <Text color="on-accent" fontSize="sm" fontWeight="medium">
          {name}
        </Text>
        <Text color="on-accent-muted" fontSize="sm">
          {email}
        </Text>
      </Box>
    </HStack>
  );
}
