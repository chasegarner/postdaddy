import {
  BackgroundProps,
  Center,
  Skeleton,
  Table,
  TableCellProps,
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
  keyGetter: (row: RowType) => string;
  rows?: RowType[] | "error";
  columns: Column<RowType>[];
  leftFloatColumn?: FloatingColumn<RowType>;
  rightFloatColumn?: FloatingColumn<RowType>;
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
      renderRows(
        props.rows,
        props.columns,
        props.keyGetter,
        errorBackgroundColor,
        props.leftFloatColumn,
        props.rightFloatColumn
      )
    ) : (
      renderSkeletonRows(props.loadingRowCount ?? 5, props.columns)
    );

  const tableHasNoRows = props.rows && props.rows.length === 0;

  return (
    <>
      <Table position="relative" {...props.tableProps}>
        <Thead bgColor={"inherit"} {...props.tableHeadProps}>
          <Tr bgColor={"inherit"}>
            {props.leftFloatColumn && (
              <Th
                position={"sticky"}
                left={0}
                bgColor={"inherit"}
                {...props.tableColumnHeaderProps}
              >
                {props.leftFloatColumn.header}
              </Th>
            )}
            {props.columns.map((column, index) => (
              <Th
                bgColor={"inherit"}
                key={`column-${column.header}`}
                maxW={column.maxWidth}
                {...props.tableColumnHeaderProps}
              >
                {column.header}
              </Th>
            ))}
            {props.rightFloatColumn && (
              <Th
                position={"sticky"}
                right={0}
                bgColor={"inherit"}
                {...props.tableColumnHeaderProps}
              >
                {props.rightFloatColumn.header}
              </Th>
            )}
          </Tr>
        </Thead>
        {props.rows !== "error" && (
          <Tbody bgColor={"inherit"}>{innerContent}</Tbody>
        )}
      </Table>
      {props.rows === "error" && innerContent}
      {tableHasNoRows && (props.noDataContent ?? null)}
    </>
  );
};

function renderRows<RowType>(
  rows: RowType[],
  columns: Column<RowType>[],
  keyGetter: (row: RowType) => string,
  errorBackgroundColor: BackgroundProps["bgColor"],
  leftFloat?: FloatingColumn<RowType>,
  rightFloat?: FloatingColumn<RowType>
) {
  const tableRowInfo: [JSX.Element[], RowType, boolean][] = rows.map(
    (row, index) => {
      let rowValid = true;
      const tableData = columns.map((column, colIndex) => {
        // TODO: Cast is a workaround for React 18
        const cell = row[
          column.accessor as keyof typeof row
        ] as unknown as string;
        const isValid = column.isValid?.(row) ?? true;

        let element: JSX.Element | string | null;

        if (!isValid && column.invalidTransformer) {
          element = column.invalidTransformer(row, index);
        } else {
          element = column.transformer?.(row, index) ?? cell;
        }

        if (!isValid) {
          rowValid = false;
        }

        const tdKey = `data-${index}-${colIndex}-${keyGetter(row)}`;
        console.log(`Rendering ${tdKey}`);
        return (
          <Td
            textAlign={column.align ?? "inherit"}
            maxW={column.maxWidth}
            whiteSpace={column.whiteSpace ?? "nowrap"}
            key={tdKey}
            maxWidth={column.fullWidth ? "99%" : "inherit"}
          >
            {element}
          </Td>
        );
      });
      return [tableData, row, rowValid];
    }
  );

  return tableRowInfo.map((contents, index) => {
    const [tableData, row, isValid] = contents;
    return (
      <Tr
        bgColor={!isValid ? errorBackgroundColor : "inherit"}
        key={`row-${index}-${keyGetter(row)}`}
      >
        {leftFloat && (
          <Td bgColor={"inherit"} position={"sticky"} left={0}>
            {leftFloat.builder(row)}
          </Td>
        )}
        {tableData}
        {rightFloat && (
          <Td bgColor={"inherit"} position={"sticky"} right={0}>
            {rightFloat.builder(row)}
          </Td>
        )}
      </Tr>
    );
  });
}

function renderSkeletonRows<RowType>(
  rowCount: number,
  columns: Column<RowType>[]
) {
  return [...Array(rowCount)].map((_, index) => (
    <Tr key={`skeleton-row-${index}`}>
      {columns.map((column, index) => {
        return (
          <Td whiteSpace="nowrap" key={`skeleton-data-${index}`}>
            <Skeleton>{"Loading..."}</Skeleton>
          </Td>
        );
      })}
    </Tr>
  ));
}

export interface Column<RowType> {
  header: string | JSX.Element;
  align?: TableCellProps["textAlign"];
  accessor?: string;
  transformer?: (row: RowType, index: number) => string | JSX.Element | null;
  maxWidth?: TableColumnHeaderProps["maxW"];
  whiteSpace?: TableColumnHeaderProps["whiteSpace"];
  isValid?: (row: RowType) => boolean;
  invalidTransformer?: (
    row: RowType,
    index: number
  ) => string | JSX.Element | null;
  fullWidth?: boolean;
}

export interface FloatingColumn<RowType> {
  header?: string;
  builder: (row: RowType) => string | JSX.Element | null;
}

export default RPTable;
