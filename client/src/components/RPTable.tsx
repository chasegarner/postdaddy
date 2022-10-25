import {
  BackgroundProps,
  Center,
  Skeleton,
  Table,
  TableColumnHeaderProps,
  TableHeadProps,
  TableProps,
  Tbody,
  Td,
  Text,
  Th,
  Thead,
  Tr,
  useColorModeValue,
} from "@chakra-ui/react";
import React from "react";

interface Props<RowType> {
  rows?: RowType[] | "error";
  columns: Column<RowType>[];
  loadingRowCount?: number;
  noDataContent?: React.ReactNode;
  errorView?: React.ReactNode;
  tableHeadProps?: TableHeadProps;
  tableColumnHeaderProps?: TableColumnHeaderProps;
  tableProps?: TableProps;
}

// TODO: Empty table view, error table view
export const RPTable = <RowType,>(props: Props<RowType>) => {
  const errorBackgroundColor: BackgroundProps["bgColor"] = useColorModeValue(
    "red.100",
    "red.900"
  );
  const innerContent =
    props.rows === "error" ? (
      props.errorView ? (
        props.errorView
      ) : (
        <Center width={"100%"}>
          <Text>Failed to load table data. Please try again later.</Text>
        </Center>
      )
    ) : props.rows ? (
      renderRows(props.rows, props.columns, errorBackgroundColor)
    ) : (
      renderSkeletonRows(props.loadingRowCount ?? 5, props.columns)
    );

  const tableHasNoRows = props.rows && props.rows.length === 0;

  return (
    <>
      <Table {...props.tableProps}>
        <Thead {...props.tableHeadProps}>
          <Tr>
            {props.columns.map((column, index) => (
              <Th
                bgColor={"inherit"}
                key={index}
                maxW={column.maxWidth}
                {...props.tableColumnHeaderProps}
              >
                {column.header}
              </Th>
            ))}
          </Tr>
        </Thead>
        {props.rows !== "error" && <Tbody>{innerContent}</Tbody>}
      </Table>
      {props.rows === "error" && innerContent}
      {tableHasNoRows && (props.noDataContent ?? null)}
    </>
  );
};

function renderRows<RowType>(
  rows: RowType[],
  columns: Column<RowType>[],
  errorBackgroundColor: BackgroundProps["bgColor"]
) {
  const tableRowInfo: [JSX.Element[], boolean][] = rows.map((row, index) => {
    let rowValid = true;
    const tableData = columns.map((column, colIndex) => {
      // TODO: Cast is a workaround for React 18
      const cell = row[
        column.accessor as keyof typeof row
      ] as unknown as string;
      const isValid = column.isValid?.(row) ?? true;
      const element = isValid
        ? column.transformer?.(row, index) ?? cell
        : column.invalidTransformer?.(row, index) ?? (
            <Text fontWeight={"semibold"} color={"red.500"}>
              {cell}
            </Text>
          );
      if (!isValid) {
        rowValid = false;
      }
      return (
        <Td
          maxW={column.maxWidth}
          whiteSpace={column.whiteSpace ?? "nowrap"}
          key={index}
        >
          {element}
        </Td>
      );
    });
    return [tableData, rowValid];
  });

  return tableRowInfo.map((contents, index) => {
    const [tableData, isValid] = contents;
    return (
      <Tr bgColor={!isValid ? errorBackgroundColor : "inherit"} key={index}>
        {tableData}
      </Tr>
    );
  });
}

function renderSkeletonRows<RowType>(
  rowCount: number,
  columns: Column<RowType>[]
) {
  return [...Array(rowCount)].map((_, index) => (
    <Tr key={index}>
      {columns.map((column, index) => {
        return (
          <Td whiteSpace="nowrap" key={index}>
            <Skeleton>{"Loading..."}</Skeleton>
          </Td>
        );
      })}
    </Tr>
  ));
}

export interface Column<RowType> {
  header: string | JSX.Element;
  accessor?: string;
  transformer?: (row: RowType, index: number) => string | JSX.Element | null;
  maxWidth?: TableColumnHeaderProps["maxW"];
  whiteSpace?: TableColumnHeaderProps["whiteSpace"];
  isValid?: (row: RowType) => boolean;
  invalidTransformer?: (
    row: RowType,
    index: number
  ) => string | JSX.Element | null;
}

export default RPTable;
