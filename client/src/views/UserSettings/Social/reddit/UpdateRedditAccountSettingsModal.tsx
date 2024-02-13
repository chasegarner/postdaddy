import React from "react";
import { ManagableDialogProps } from "../../../../components/ActionDialog";
import { RedditAccount } from "../../../../model/app-context";
import DialogBox from "../../../../components/DialogBox";
import {
  Center,
  Select,
  Spinner,
  Stack,
  Text,
  useToast,
} from "@chakra-ui/react";
import { useApplicationContext } from "../../../../context/UserInfoContext";
import {
  RedditAccountSettings,
  getRedditAccountSettings,
  linkRedgifsAccountToRedditAccount,
  unlinkRedgifsAccountFromRedditAccount,
} from "../../../../api/reddit";
import { showErrorNotification } from "../../../../context/NotificationContext";
import { useIsDesktop } from "../../../../hooks/desktop";

interface OwnProps {
  account: RedditAccount;
}

type Props = ManagableDialogProps & OwnProps;

export function UpdateRedditAccountSettingsModal(props: Props) {
  const appContext = useApplicationContext();
  const toast = useToast();
  const { account, isOpen, onClose, onCloseComplete } = props;

  const isDesktop = useIsDesktop();

  const [accountSettings, setAccountSettings] = React.useState<
    RedditAccountSettings | "error" | undefined
  >();
  const [settingsSaving, setSettingsSaving] = React.useState(false);

  const loadAccountSettings = async () => {
    const [success, response] = await getRedditAccountSettings(
      account.username,
    );

    if (success) {
      setAccountSettings(response.settings);
    } else {
      setAccountSettings("error");
    }
  };

  React.useEffect(() => {
    loadAccountSettings();
  }, []);

  const updateLinkedRedgifsAccount = async (redgifsUsername: string | null) => {
    setSettingsSaving(true);
    if (redgifsUsername === "" || redgifsUsername === null) {
      const [success, response] = await unlinkRedgifsAccountFromRedditAccount(
        account.username,
      );
      if (success) {
        onClose();
      } else {
        showErrorNotification(
          toast,
          "Failed to update Reddit account settings",
          response,
        );
      }
    } else {
      const [success, response] = await linkRedgifsAccountToRedditAccount(
        account.username,
        redgifsUsername,
      );
      if (success) {
        onClose();
      } else {
        showErrorNotification(
          toast,
          "Failed to update Reddit account settings",
          response,
        );
      }
    }
    setSettingsSaving(false);
  };

  return (
    <DialogBox
      cancelButtonTitle="Discard Changes"
      isOpen={isOpen}
      modalProps={{ size: "2xl" }}
      okButtonAction={() => {
        if (accountSettings !== undefined && accountSettings !== "error") {
          updateLinkedRedgifsAccount(accountSettings.redgifs_account);
        }
      }}
      okButtonProps={{
        isDisabled:
          accountSettings === undefined || accountSettings === "error",
        isLoading: settingsSaving,
      }}
      okButtonTitle="Save Changes"
      onClose={onClose}
      onCloseComplete={onCloseComplete}
      title={`Settings for u/${account.username}`}
    >
      {accountSettings === undefined && (
        <Center>
          <Spinner size="md" />
        </Center>
      )}
      {accountSettings !== undefined && accountSettings !== "error" && (
        <Stack>
          <Stack
            align={isDesktop ? "center" : "flex-start"}
            direction={isDesktop ? "row" : "column"}
            spacing={isDesktop ? "6" : "2"}
          >
            <Text whiteSpace="nowrap">Linked RedGIFs Account:</Text>
            <Select
              isDisabled={settingsSaving}
              onChange={(event) =>
                setAccountSettings({
                  ...accountSettings,
                  redgifs_account: event.target.value,
                })
              }
              value={accountSettings.redgifs_account ?? ""}
            >
              <option value="">(None)</option>
              {appContext.context.redgifs?.accounts.map((account) => (
                <option key={account.username} value={account.username}>
                  {account.username}
                </option>
              ))}
            </Select>
          </Stack>
        </Stack>
      )}
    </DialogBox>
  );
}
