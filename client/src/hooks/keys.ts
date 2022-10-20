import { useCallback, useEffect, useLayoutEffect, useRef } from "react";

type Modifier = "ctrl";

interface ShortcutCombination {
  key: string;
  modifier: Modifier;
}

export const useKeyPress = (
  shortcut: ShortcutCombination,
  callback: (event: KeyboardEvent) => void,
  node = null
) => {
  // implement the callback ref pattern
  const callbackRef = useRef(callback);
  useLayoutEffect(() => {
    callbackRef.current = callback;
  });

  // handle what happens on key press
  const handleKeyPress = useCallback(
    (event: KeyboardEvent) => {
      const isMacBrowser = /Mac|iPod|iPhone|iPad/.test(navigator.platform);
      // check if one of the key is part of the ones we want
      if (event.key === shortcut.key) {
        console.log(event.metaKey);
        if (shortcut.modifier === "ctrl" && event.ctrlKey) {
          callbackRef.current(event);
        }
      }
    },
    [shortcut]
  );

  useEffect(() => {
    // target is either the provided node or the document
    const targetNode = node ?? document;
    // attach the event listener
    targetNode && targetNode.addEventListener("keydown", handleKeyPress);

    // remove the event listener
    return () =>
      targetNode && targetNode.removeEventListener("keydown", handleKeyPress);
  }, [handleKeyPress, node]);
};
