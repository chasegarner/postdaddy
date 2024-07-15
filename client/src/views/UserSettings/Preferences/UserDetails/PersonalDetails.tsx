import {
  Button,
  FormControl,
  Grid,
  GridItem,
  Stack,
  StackDivider,
  StackProps,
  Text,
  useDisclosure,
} from "@chakra-ui/react";
import * as React from "react";
import { useApplicationData } from "../../../../context/ApplicationStateContext";
import { Card } from "../../../../components/Card";
import { HeadingGroup } from "../../HeadingGroup";
import { WarningTwoIcon } from "@chakra-ui/icons";
import { ChangePasswordDialog } from "./ChangePasswordDialog";
import { useIsDesktop } from "../../../../hooks/desktop";
import { useActionModal } from "../../../../components/ActionDialog";
import { ChangeEmailDialog } from "./ChangeEmailDialog";
import { ChangeNameDialog } from "./ChangeNameDialog";

export function PersonalDetails(props: StackProps) {
  return (
    <Stack as="section" spacing="6" {...props}>
      <HeadingGroup
        description="Update your account details and login credentials."
        size="xs"
        title="Personal Details"
      />
      <EditUserForm />
    </Stack>
  );
}

function EditUserForm() {
  const { user } = useApplicationData();
  const isDesktop = useIsDesktop();
  const { pushModal } = useActionModal();
  const changePasswordDialogState = useDisclosure();

  const emailVerified = user.email_verified;
  const nameProvided = user.name.trim() !== "";

  return (
    <Card>
      <Stack divider={<StackDivider />} spacing="5">
        <FormControl id="name">
          <Grid
            alignItems="center"
            gap={isDesktop ? "5" : "1"}
            templateColumns={isDesktop ? "1fr 4fr" : "1fr"}
          >
            <GridItem>
              <Text color="emphasized" fontSize="sm" fontWeight="medium">
                Name
              </Text>
            </GridItem>
            <GridItem>
              <Grid
                alignItems={"center"}
                gap={4}
                templateColumns={"minmax(0, 1fr) auto"}
              >
                <GridItem>
                  <Text
                    textOverflow={"ellipsis"}
                    whiteSpace={"nowrap"}
                    overflow={"hidden"}
                    fontSize={isDesktop ? "md" : "sm"}
                    fontStyle={nameProvided ? undefined : "italic"}
                  >
                    {nameProvided ? user.name : "(unnamed)"}
                  </Text>
                </GridItem>
                <GridItem>
                  <Button
                    onClick={() => pushModal(ChangeNameDialog, {})}
                    size={isDesktop ? "sm" : "xs"}
                  >
                    Update
                  </Button>
                </GridItem>
              </Grid>
            </GridItem>
          </Grid>
        </FormControl>
        <FormControl id="email">
          <Grid
            alignItems="center"
            gap={isDesktop ? "5" : "1"}
            templateColumns={isDesktop ? "1fr 4fr" : "1fr"}
          >
            <GridItem>
              <Stack
                direction={isDesktop ? "column" : "row"}
                fontSize={isDesktop ? "sm" : "xs"}
                align={isDesktop ? undefined : "flex-end"}
                spacing={isDesktop ? "0.5" : "1"}
              >
                <Stack
                  alignItems="center"
                  direction="row"
                  fontSize="sm"
                  spacing="1"
                >
                  {!emailVerified && <WarningTwoIcon color="yellow.400" />}
                  <Text color="emphasized" fontWeight="medium">
                    Email
                  </Text>
                </Stack>
                {!emailVerified && (
                  <Text whiteSpace="nowrap">(not verified)</Text>
                )}
              </Stack>
            </GridItem>
            <GridItem>
              <Grid
                alignItems={"center"}
                gap={4}
                templateColumns={"minmax(0, 1fr) auto"}
              >
                <GridItem>
                  <Text
                    textOverflow={"ellipsis"}
                    whiteSpace={"nowrap"}
                    overflow={"hidden"}
                    fontSize={isDesktop ? "md" : "sm"}
                  >
                    {user.email}
                  </Text>
                </GridItem>
                <GridItem>
                  <Button
                    onClick={() => pushModal(ChangeEmailDialog, {})}
                    size={isDesktop ? "sm" : "xs"}
                  >
                    Update
                  </Button>
                </GridItem>
              </Grid>
            </GridItem>
          </Grid>
        </FormControl>
        <FormControl id="new-password">
          <Stack alignItems="center" direction="row" justify="space-between">
            <Text color="emphasized" fontSize="sm" fontWeight="medium">
              Password
            </Text>
            <Button
              onClick={() => changePasswordDialogState.onOpen()}
              size={isDesktop ? "sm" : "xs"}
            >
              Update
            </Button>
          </Stack>
        </FormControl>
      </Stack>
      <ChangePasswordDialog
        isOpen={changePasswordDialogState.isOpen}
        onClose={changePasswordDialogState.onClose}
      />
    </Card>
  );
}
