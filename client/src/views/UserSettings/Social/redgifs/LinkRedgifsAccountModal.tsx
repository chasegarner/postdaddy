import React from "react";
import { ManagableDialogProps } from "../../../../components/ActionDialog";
import {
  Button,
  Modal,
  ModalBody,
  ModalCloseButton,
  ModalContent,
  ModalFooter,
  ModalHeader,
  ModalOverlay,
  Stack,
  Text,
  useToast,
} from "@chakra-ui/react";
import { MultiSelectDropdown } from "../../../../components/filter/button/MultiSelectDropdown";
import { useApplicationContext } from "../../../../context/UserInfoContext";
import { useSearchParams } from "react-router-dom";
import { linkRedgifsAccountToSocialAccounts } from "../../../../api/redgifs";
import {
  NotificationType,
  showNotification,
  showErrorNotification,
} from "../../../../context/NotificationContext";

type OwnProps = {
  redgifsAccountName: string;
};

type Props = ManagableDialogProps & OwnProps;

export function LinkRedgifsAccountModal(props: Props) {
  const appContext = useApplicationContext();
  const toast = useToast();

  const [searchParams, setSearchParams] = useSearchParams();

  const [loading, setLoading] = React.useState(false);
  const [selectedAccounts, setSelectedAccounts] = React.useState<string[]>([]);

  const options = appContext.context.reddit.accounts.map((account) => {
    return {
      displayName: account.username,
      value: account.username.toLowerCase(),
    };
  });

  return (
    <Modal
      isOpen={props.isOpen}
      onClose={props.onClose}
      onCloseComplete={props.onCloseComplete}
      size="xl"
      closeOnEsc={false}
      closeOnOverlayClick={false}
    >
      <ModalOverlay />
      <ModalContent>
        <ModalHeader userSelect="none">Link to Reddit Accounts</ModalHeader>
        <ModalBody>
          <Stack spacing={4}>
            <Text>
              Select the Reddit accounts you want to use with the RedGIFs
              account{" "}
              <Text as="span" fontWeight={"semibold"}>
                {props.redgifsAccountName}
              </Text>
              :
            </Text>
            {/* TODO (PD-349): Add an account searchbar */}
            <MultiSelectDropdown
              title="Reddit Accounts"
              selectTitle={`${selectedAccounts.length} Account${
                selectedAccounts.length === 1 ? "" : "s"
              } Selected`}
              options={options}
              selectedOptions={selectedAccounts}
              onOptionsChange={(selectedOptions) =>
                setSelectedAccounts(selectedOptions)
              }
            ></MultiSelectDropdown>
            <Text color={"muted"} fontSize={"sm"}>
              To link more Reddit accounts to this RedGIFs account later, edit
              the settings for each individual Reddit account.
            </Text>
          </Stack>
        </ModalBody>
        <ModalFooter>
          <Button
            isLoading={loading}
            loadingText={"Linking accounts..."}
            onClick={async () => {
              setLoading(true);
              if (selectedAccounts.length > 0) {
                const [success, response] =
                  await linkRedgifsAccountToSocialAccounts(
                    props.redgifsAccountName,
                    selectedAccounts,
                  );
                if (success) {
                  showNotification(
                    {
                      title: "RedGIFs account linked",
                      description: `RedGIFs account ${
                        props.redgifsAccountName
                      } was linked to ${
                        selectedAccounts.length
                      } Reddit account${
                        selectedAccounts.length === 1 ? "" : "s"
                      }.`,
                      type: NotificationType.Success,
                      hasClose: true,
                    },
                    toast,
                  );
                } else {
                  showErrorNotification(
                    toast,
                    "Failed to link RedGIFs accounts to Reddit accounts",
                    response,
                  );
                }
              } else {
                showNotification(
                  {
                    title: "Skipped linking RedGIFs account",
                    description:
                      "You can link accounts later via Account Settings.",
                    type: NotificationType.Informational,
                    hasClose: true,
                  },
                  toast,
                );
              }
              setLoading(false);
              searchParams.delete("redgifs_account");
              setSearchParams(searchParams);
              props.onClose();
            }}
            colorScheme="blue"
          >
            Link {selectedAccounts.length} Account
            {selectedAccounts.length === 1 ? "" : "s"}
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}
