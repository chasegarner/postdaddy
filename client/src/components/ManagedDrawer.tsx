import React from "react";
import {
  Button,
  ButtonProps,
  Drawer,
  DrawerBody,
  DrawerCloseButton,
  DrawerContent,
  DrawerFooter,
  DrawerHeader,
  DrawerOverlay,
  DrawerProps,
  useDisclosure,
} from "@chakra-ui/react";
import { actionStackStore } from "../utilities/ActionStack/action-stack.store";

interface DrawerOptions {
  title: React.ReactNode;
  children: React.ReactNode;
  action: (close: () => void, setLoading: (loading: boolean) => void) => void;
  actionButtonText?: string;
  actionButtonProps?: Partial<ButtonProps>;
  cancelButtonText?: string;
  cancelButtonProps?: Partial<ButtonProps>;
  drawerProps?: Partial<DrawerProps>;
}

interface Props extends DrawerOptions {
  id: number;
}

export function ManagedDrawer(props: Props) {
  const disclosure = useDisclosure();
  const [loading, setLoading] = React.useState(false);

  React.useEffect(() => {
    disclosure.onOpen();
  }, []);

  return (
    <Drawer
      isOpen={disclosure.isOpen}
      placement="bottom"
      onClose={disclosure.onClose}
      onCloseComplete={() => actionStackStore.removeItem(props.id)}
      {...props.drawerProps}
    >
      <DrawerOverlay />
      <DrawerContent>
        {props.actionButtonText === undefined &&
          props.cancelButtonText === undefined && <DrawerCloseButton />}
        <DrawerHeader>{props.title}</DrawerHeader>

        <DrawerBody>{props.children}</DrawerBody>

        <DrawerFooter>
          {props.cancelButtonText && (
            <Button
              isDisabled={loading}
              variant="outline"
              onClick={disclosure.onClose}
            >
              {props.cancelButtonText}
            </Button>
          )}
          {props.actionButtonText && (
            <Button
              isLoading={loading}
              onClick={() => props.action(disclosure.onClose, setLoading)}
              colorScheme="blue"
              {...props.actionButtonProps}
            >
              {props.actionButtonText}
            </Button>
          )}
        </DrawerFooter>
      </DrawerContent>
    </Drawer>
  );
}

export const useManagedDrawer = () => {
  function showDrawer(options: DrawerOptions) {
    const thisKey = actionStackStore.getNextKey();
    const drawer = (
      <ManagedDrawer {...options} key={thisKey} id={thisKey}>
        {options.children}
      </ManagedDrawer>
    );
    actionStackStore.push({
      element: drawer,
      id: thisKey,
    });
  }

  return {
    showDrawer,
  };
};
