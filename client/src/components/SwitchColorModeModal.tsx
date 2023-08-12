import {
  HStack,
  Icon,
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
import React from "react";
import { FaCog, FaMoon, FaSun } from "react-icons/fa";
import { updateSettings } from "../api/settings";
import { showApiError } from "../context/NotificationContext";
import {
  useApplicationContext,
  useContextDispatch,
} from "../context/UserInfoContext";
import { AllSwitches } from "../model/app-context";
import { ManagableDialogProps } from "./ActionDialog";
import { RadioCard, RadioCardGroup } from "./RadioCardGroup";

interface OwnProps {}

type Props = ManagableDialogProps & OwnProps;

const colorModeOptions = [
  {
    title: "System",
    description: "Match your system's color mode.",
    value: "system",
    icon: FaCog,
  },
  {
    title: "Light",
    description: "Always use the light color mode.",
    value: "light",
    icon: FaSun,
  },
  {
    title: "Dark",
    description: "Always use the dark color mode.",
    value: "dark",
    icon: FaMoon,
  },
] as const;

export function SwitchColorModeModal(props: Props) {
  const toast = useToast();

  const settings = useApplicationContext().user.settings;
  const dispatch = useContextDispatch();

  const initialMode = settings.color_mode;

  async function updateColorMode(colorMode: AllSwitches["color_mode"]) {
    props.onClose();

    if (colorMode === settings.color_mode) {
      return;
    }

    const [success, response] = await updateSettings(
      { color_mode: colorMode },
      dispatch,
    );

    if (!success) {
      showApiError(toast, "Could not update color mode", response);
    }
  }

  return (
    <Modal
      size="xl"
      isOpen={props.isOpen}
      onClose={props.onClose}
      onCloseComplete={props.onCloseComplete}
    >
      <ModalOverlay />
      <ModalContent>
        <ModalHeader userSelect={"none"}>Color Mode</ModalHeader>
        <ModalCloseButton />
        <ModalBody>
          <RadioCardGroup defaultValue={initialMode} spacing="3">
            {colorModeOptions.map((option) => (
              <RadioCard
                key={option.value}
                value={option.value}
                onClick={() => updateColorMode(option.value)}
              >
                <HStack pl={2} spacing={5}>
                  <Icon as={option.icon} boxSize={6} />
                  <Stack spacing={0}>
                    <Text
                      userSelect={"none"}
                      color="emphasized"
                      fontWeight="medium"
                      fontSize="sm"
                    >
                      {option.title}
                    </Text>
                    <Text userSelect={"none"} color="muted" fontSize="sm">
                      {option.description}
                    </Text>
                  </Stack>
                </HStack>
              </RadioCard>
            ))}
          </RadioCardGroup>
        </ModalBody>
        <ModalFooter></ModalFooter>
      </ModalContent>
    </Modal>
  );
}
