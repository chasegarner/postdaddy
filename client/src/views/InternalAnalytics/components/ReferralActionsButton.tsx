import React from "react";
import { UserReferralInfo } from "../../../api/internal_analytics";
import {
  IconButton,
  Menu,
  MenuButton,
  MenuItem,
  MenuList,
  Portal,
  useToast,
} from "@chakra-ui/react";
import { FaEllipsisH } from "react-icons/fa";
import {
  useApplicationData,
  useReloadApplicationState,
} from "../../../context/ApplicationStateContext";
import { attemptSpoof } from "../../../team";
import { useNavigate } from "react-router-dom";
import { Paths } from "../../../routes";
import { showErrorNotification } from "../../../context/NotificationContext";

type Props = {
  referral: UserReferralInfo;
};

export function ReferralsActionButton(props: Props) {
  const { referral } = props;
  const { user } = useApplicationData();
  const reloadApplicationState = useReloadApplicationState();
  const navigate = useNavigate();
  const toast = useToast();

  async function spoofUser() {
    const [success, response] = await attemptSpoof(
      referral.email_address,
      reloadApplicationState,
    );
    if (success) {
      navigate(Paths.ScheduledPosts);
    } else {
      showErrorNotification(toast, "Could not spoof user.", response);
    }
  }

  return (
    <Menu placement="bottom-end">
      <MenuButton
        aria-label={`Actions for ${referral.email_address}`}
        as={IconButton}
        icon={<FaEllipsisH />}
        onClick={(e) => e.stopPropagation()}
        variant="ghost"
      />
      <Portal>
        <MenuList>
          {user.spoofer && (
            <MenuItem onClick={spoofUser}>
              Spoof {referral.email_address}
            </MenuItem>
          )}
        </MenuList>
      </Portal>
    </Menu>
  );
}
