import {
  HStack,
  IconButton,
  Stack,
  useDisclosure,
  useToast,
} from "@chakra-ui/react";
import React from "react";
import { FaEllipsisH, FaTrash } from "react-icons/fa";
import { ApiErrorType } from "../../api/base";
import {
  ContentFile,
  deleteFiles,
  getAllContent,
  GetAllContentResponse,
} from "../../api/content";
import { useActionModal } from "../../components/ActionDialog";
import RPTable, { Column } from "../../components/RPTable";
import { Uploader } from "../../components/uploader/Uploader";
import { showApiError } from "../../context/NotificationContext";
import { Paginator } from "../../utilities/new-page";
import { ContentToolbar } from "./ContentToolbar";

export function MyContentView() {
  const toast = useToast();

  const uploaderDisclosure = useDisclosure();

  async function requestMaker(
    cursor: string | undefined
  ): Promise<[true, GetAllContentResponse] | [false, ApiErrorType]> {
    const [success, response] = await getAllContent(cursor);
    if (success) {
      return [true, response];
    }
    return [false, response];
  }

  function dataLoader(response: GetAllContentResponse) {
    return response.files;
  }

  function cursorBuilder(
    response: GetAllContentResponse,
    lastCursor: string | undefined
  ) {
    return response.cursor === undefined ? false : response.cursor;
  }

  function onError(error: ApiErrorType) {
    showApiError(toast, "Failed to load files", error);
    return true;
  }

  function onSuccess(
    data: ContentFile[],
    lastCursor: string | undefined,
    hasNext: boolean
  ) {
    setFiles(data);
  }

  const [files, setFiles] = React.useState<ContentFile[] | undefined>();
  const [filePaginator] = React.useState(
    new Paginator(
      {
        requestMaker,
        dataLoader,
        cursorBuilder,
        onError,
        onSuccess,
      },
      undefined
    )
  );

  React.useEffect(() => {
    filePaginator.loadData();
  }, []);

  return (
    <Stack padding={6} spacing={6}>
      <ContentToolbar onUploadClick={uploaderDisclosure.onOpen} />
      <Uploader
        isOpen={uploaderDisclosure.isOpen}
        onClose={uploaderDisclosure.onClose}
      />
      <FilesTableView files={files} />
    </Stack>
  );
}

function formatBytes(a: number, b = 2) {
  if (!+a) return "0 Bytes";
  const c = 0 > b ? 0 : b,
    d = Math.floor(Math.log(a) / Math.log(1024));
  return `${parseFloat((a / Math.pow(1024, d)).toFixed(c))} ${
    ["Bytes", "KB", "MB", "GB", "TB", "PB", "EB", "ZB", "YB"][d]
  }`;
}

interface FilesTableViewProps {
  files: ContentFile[] | undefined;
}

function FilesTableView(props: FilesTableViewProps) {
  const { showModal } = useActionModal();

  const tableColumns: Column<ContentFile>[] = [
    {
      header: "Filename",
      transformer: (file) => file.filename,
    },
    {
      header: "Size",
      transformer: (file) => formatBytes(file.size),
    },
    {
      header: "",
      transformer: (file) => (
        <HStack>
          <IconButton
            icon={<FaTrash />}
            aria-label={`Delete ${file.filename}`}
            onClick={() =>
              showModal({
                title: "Confirm Delete",
                children: <>Delete file {`${file.filename}`}?</>,
                action: async (close, setLoading) => {
                  setLoading(true);
                  await deleteFiles([file.id]);
                  setLoading(false);
                  close();
                },
                actionButtonText: `Delete "${file.filename}"`,
                actionButtonProps: { colorScheme: "red" },
              })
            }
          />
          <IconButton
            icon={<FaEllipsisH />}
            aria-label={`See more for ${file.filename}`}
          />
        </HStack>
      ),
    },
  ];

  return (
    <RPTable
      columns={tableColumns}
      keyGetter={(item) => item.id}
      rows={props.files}
    />
  );
}
