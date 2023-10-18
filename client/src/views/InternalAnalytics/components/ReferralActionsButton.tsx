import React from "react";
import { UserReferralInfo } from "../../../api/internal_analytics";
import { IconButton, Menu, MenuButton, MenuItem, MenuList, Portal } from "@chakra-ui/react";
import { FaEllipsisH } from "react-icons/fa";

type Props = {
  referral: UserReferralInfo;
}

export function ReferralsActionButton(props: Props) {
  const {referral} = props;

  return (
    <Menu placement="bottom-end">
      <MenuButton
        aria-label={`Actions for ${referral.email_address}`}
        as={IconButton}
        icon={<FaEllipsisH />}
        onClick={(e) => e.stopPropagation()}
        variant={"ghost"}
      />
      <Portal>
        <MenuList>
          <MenuItem
            onClick={(e) => {

            }}
          >
            See more info
          </MenuItem>
        </MenuList>
      </Portal>
    </Menu>
  );
}
