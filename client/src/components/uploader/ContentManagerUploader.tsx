import React from "react";

import {
  Box,
  Center,
  Select,
  Spinner,
  Stack,
  Text,
  useColorModeValue,
} from "@chakra-ui/react";
import {
  ContentClassification,
  getContentUploadUrlParameters,
  SignedUploadParameters,
} from "@/api/content";
import { useIsDesktop } from "@/hooks/desktop";
import {
  FileUploaderInline,
  UploadCtxProvider,
  OutputFileEntry,
  TProps,
} from "@uploadcare/react-uploader";
import "@uploadcare/react-uploader/core.css";
import "./custom.css";
import { OutOfStorageView } from "./OutOfStorageView";

interface Props {
  allowMultiple: boolean;
  onUploadStart?: () => void;
  onUploadComplete?: (
    files: OutputFileEntry<"success">[],
    uuids: string[],
  ) => void;
  onClose?: () => void;
}

export type UploaderStatus = "initial" | "uploading" | "completed";

interface InitialUploaderState {
  status: "initial";
}

interface UploadingUploaderState {
  status: "uploading";
  progress: number;
}

interface CompletedUploaderState {
  status: "completed";
  files: OutputFileEntry<"success">[];
  uuids: string[];
}

type UploaderState =
  | InitialUploaderState
  | UploadingUploaderState
  | CompletedUploaderState;

export function ContentManagerUploader(props: Props) {
  const [params, setParams] = React.useState<
    SignedUploadParameters | "exceeded" | undefined
  >();

  async function generateParameters() {
    const [success, response] = await getContentUploadUrlParameters();

    if (success) {
      if (response.status === "limit_exceeded") {
        setParams("exceeded");
      } else {
        setParams(response.params);
      }
    }
  }

  React.useEffect(() => {
    generateParameters();
  }, []);

  if (params === undefined) {
    return (
      <Center minHeight="30vh">
        <Spinner size="xl" />
      </Center>
    );
  }

  if (params === "exceeded") {
    return <OutOfStorageView onClose={props.onClose} />;
  }

  return <_Uploader params={params} {...props} />;
}

type _Props = Props & {
  params: SignedUploadParameters;
};

function _Uploader(props: _Props) {
  const uploaderClassName = useColorModeValue("pd-theme", "uc-dark pd-theme");

  const isDesktop = useIsDesktop();
  const [uploaderState, setUploaderState] = React.useState<UploaderState>({
    status: "initial",
  });
  const [classification, setClassification] =
    React.useState<ContentClassification>("sfw");

  const uploaderRef = React.useRef<InstanceType<UploadCtxProvider> | null>(
    null,
  );
  const uiRef = React.useRef<HTMLDivElement>(null);

  const completeUpload = React.useCallback<
    NonNullable<TProps["onCommonUploadSuccess"]>
  >(
    (e) => {
      const uuids = e.successEntries.map((file) => `uc_${file.uuid}`);
      props.onUploadComplete?.(e.successEntries, uuids);
      props.onClose?.();
      setUploaderState({
        status: "completed",
        files: e.successEntries,
        uuids,
      });
    },
    [setUploaderState],
  );
  // Workaround for an Uploadcare React bug: onCommonUploadSuccess is called twice
  const debouncedCompleteUpload = React.useCallback(
    debounce(completeUpload, 300),
    [completeUpload],
  );

  React.useEffect(() => {
    if (uploaderState.status === "uploading") {
      hideUploaderButtons(uiRef);
      hideFileDeleteButtons(uiRef);
    } else {
      showUploaderButtons(uiRef);
    }

    if (uploaderState.status === "completed") {
      clearFileList(uiRef);
    }
  }, [uploaderState, uploaderRef]);

  return (
    <Stack direction={isDesktop ? "column" : "column-reverse"} spacing="6">
      <Box minHeight="30vh" display={"flex"} ref={uiRef}>
        <FileUploaderInline
          // Blatant abuse of Tailwind
          className="flex-1 pd-uploader"
          accept="image/jpeg, image/gif, image/png, image/webp, image/heic, image/heif, image/avif, image/tiff, video/mp4, video/quicktime"
          metadata={{
            token: props.params.token,
            classification,
          }}
          confirmUpload
          maxLocalFileSizeBytes={1_000_000_000}
          multipleMax={10}
          pubkey="6db2dd88de17c5a59049"
          secureExpire={`${props.params.expire}`}
          secureSignature={props.params.signature}
          sourceList="local, camera, url, facebook, gdrive, gphotos, dropbox, instagram, onedrive, box"
          store
          useCloudImageEditor={false}
          useLocalImageEditor={false}
          classNameUploader={uploaderClassName}
          apiRef={uploaderRef}
          onCommonUploadStart={() => {
            console.log("Upload was started...");
            props.onUploadStart?.();
            setUploaderState({ status: "uploading", progress: 0 });
          }}
          onCommonUploadSuccess={(e) => debouncedCompleteUpload(e)}
        />
      </Box>
      <Stack
        align={isDesktop ? "center" : "flex-start"}
        direction={isDesktop ? "row" : "column"}
        spacing={isDesktop ? "6" : "3"}
      >
        <Text flex={1} fontWeight="medium" whiteSpace="nowrap">
          Media Classification:
        </Text>
        <Select
          isDisabled={uploaderState.status !== "initial"}
          onChange={(e) =>
            setClassification(e.target.value as ContentClassification)
          }
          value={classification}
        >
          <option value={"sfw" satisfies ContentClassification}>
            Non-Sensitive (SFW)
          </option>
          <option value={"nsfw" satisfies ContentClassification}>
            Non-Adult NSFW
          </option>
          <option value={"adult" satisfies ContentClassification}>
            Adult NSFW
          </option>
        </Select>
      </Stack>
    </Stack>
  );
}

function hideUploaderButtons<T extends HTMLElement>(uiRef: React.RefObject<T>) {
  if (uiRef.current) {
    const uploadToolbar = uiRef.current.querySelector(
      "lr-upload-list .toolbar",
    );
    if (uploadToolbar) {
      uploadToolbar.querySelector(".add-more-btn")?.setAttribute("hidden", "");
      uploadToolbar.querySelector(".cancel-btn")?.setAttribute("hidden", "");
    }
  }
}

function hideFileDeleteButtons<T extends HTMLElement>(
  uiRef: React.RefObject<T>,
) {
  if (uiRef.current) {
    const deleteButtons = uiRef.current.querySelectorAll(
      "lr-upload-list lr-file-item .remove-btn",
    );
    deleteButtons.forEach((button) => {
      button.setAttribute("hidden", "");
    });
  }
}

function showUploaderButtons<T extends HTMLElement>(uiRef: React.RefObject<T>) {
  if (uiRef.current) {
    const uploadToolbar = uiRef.current.querySelector(
      "lr-upload-list .toolbar",
    );
    if (uploadToolbar) {
      uploadToolbar.querySelector(".add-more-btn")?.removeAttribute("hidden");
      uploadToolbar.querySelector(".cancel-btn")?.removeAttribute("hidden");
    }
  }
}

function clearFileList<T extends HTMLElement>(uiRef: React.RefObject<T>) {
  if (uiRef.current) {
    const uploadList = uiRef.current.querySelector("lr-upload-list");
    if (uploadList) {
      // @ts-expect-error
      uploadList?.["init$"]?.onCancel();
    }
  }
}

function debounce<T extends (...args: any[]) => void>(
  func: T,
  wait: number,
): (...args: Parameters<T>) => void {
  let timeout: number | null;
  return function (...args: Parameters<T>) {
    if (timeout !== null) {
      clearTimeout(timeout);
    }
    timeout = window.setTimeout(() => {
      func(...args);
    }, wait);
  };
}
