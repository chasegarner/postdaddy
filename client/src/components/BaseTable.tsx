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
  useToken,
} from "@chakra-ui/react";
import React from "react";

interface Props<RowType, ErrorType = void> {
  keyGetter: (row: RowType) => string;
  rows?: RowType[] | "error";
  columns: Column<RowType, ErrorType>[];
  leftFloatColumn?: FloatingColumn<RowType>;
  rightFloatColumn?: FloatingColumn<RowType>;
  loadingRowCount?: number;
  noDataContent?: React.ReactNode;
  errorView?: React.ReactNode;
  tableHeadProps?: TableHeadProps;
  tableColumnHeaderProps?: TableColumnHeaderProps;
  tableProps?: TableProps;
  stickyHeaders?: boolean;
}

export function RpTable<RowType, ErrorType = void>(
  props: Props<RowType, ErrorType>,
) {
  const errorBackgroundColor: BackgroundProps["bgColor"] = useColorModeValue(
    "red.100",
    "red.900",
  );
  // TODO: All rows views are recomputed when a single row changes. Surely there can be an optimization here.
  const innerContent =
    props.rows === "error"
      ? props.errorView ?? (
          <Center width="100%">
            <Text>Failed to load table data. Please try again later.</Text>
          </Center>
        )
      : props.rows
      ? renderRows(
          props.rows,
          props.columns,
          props.keyGetter,
          errorBackgroundColor,
          props.leftFloatColumn,
          props.rightFloatColumn,
        )
      : renderSkeletonRows(props.loadingRowCount ?? 5, props.columns);

  const tableHasNoRows = props.rows && props.rows.length === 0;

  const [gray400] = useToken(
    // the key within the theme, in this case `theme.colors`
    "colors",
    // the subkey(s), resolving to `theme.colors.red.100`
    ["gray.400"],
    // a single fallback or fallback array matching the length of the previous arg
  );

  return (
    <>
      <Table width="100%" {...props.tableProps}>
        <Thead bgColor="inherit" {...props.tableHeadProps}>
          <Tr bgColor="inherit">
            {props.leftFloatColumn && (
              <Th
                bgColor="inherit"
                boxShadow={
                  props.stickyHeaders
                    ? `inset 0 1px 0 ${gray400}, inset 0 -1px 0 ${gray400}`
                    : "inherit"
                }
                left={0}
                position="sticky"
                top={props.stickyHeaders ? "0" : "inherit"}
                zIndex="1"
                {...props.tableColumnHeaderProps}
              >
                {props.leftFloatColumn.header}
              </Th>
            )}
            {props.columns.map((column, index) => (
              <Th
                bgColor="inherit"
                boxShadow={
                  props.stickyHeaders
                    ? `inset 0 1px 0 ${gray400}, inset 0 -1px 0 ${gray400}`
                    : "inherit"
                }
                key={`column-${column.header}`}
                maxW={column.maxWidth}
                minW={column.minWidth}
                position={props.stickyHeaders ? "sticky" : "inherit"}
                textAlign={column.align ?? "inherit"}
                top={props.stickyHeaders ? "0" : "inherit"}
                zIndex="1"
                {...props.tableColumnHeaderProps}
              >
                {column.header}
              </Th>
            ))}
            {props.rightFloatColumn && (
              <Th
                bgColor="inherit"
                boxShadow={
                  props.stickyHeaders
                    ? `inset 0 1px 0 ${gray400}, inset 0 -1px 0 ${gray400}`
                    : "inherit"
                }
                position="sticky"
                right={0}
                top={props.stickyHeaders ? "0" : "inherit"}
                zIndex="1"
                {...props.tableColumnHeaderProps}
              >
                {props.rightFloatColumn.header}
              </Th>
            )}
          </Tr>
        </Thead>
        {props.rows !== "error" && (
          <Tbody bgColor="inherit">{innerContent}</Tbody>
        )}
      </Table>
      {props.rows === "error" && innerContent}
      {tableHasNoRows && (props.noDataContent ?? null)}
    </>
  );
}

function renderRows<RowType, ErrorType = void>(
  rows: RowType[],
  columns: Column<RowType, ErrorType>[],
  keyGetter: (row: RowType) => string,
  errorBackgroundColor: BackgroundProps["bgColor"],
  leftFloat?: FloatingColumn<RowType>,
  rightFloat?: FloatingColumn<RowType>,
) {
  const tableRowInfo: [JSX.Element[], RowType, boolean][] = rows.map(
    (row, index) => {
      let rowValid = true;
      const tableData = columns.map((column, colIndex) => {
        // TODO: Cast is a workaround for React 18
        const cell = row[
          column.accessor as keyof typeof row
        ] as unknown as string;
        const errors = column.errors?.(row);

        let element: JSX.Element | string | null;

        if (errors && column.errorTransformer) {
          element = column.errorTransformer(row, errors, index);
        } else {
          element = column.transformer?.(row, index) ?? cell;
        }

        if (errors) {
          rowValid = false;
        }

        const tdKey = `data-${index}-${colIndex}-${keyGetter(row)}`;
        return (
          <Td
            key={tdKey}
            maxW={column.maxWidth}
            maxWidth={column.fullWidth ? "99%" : "inherit"}
            minW={column.minWidth}
            textAlign={column.align ?? "inherit"}
            whiteSpace={column.whiteSpace ?? "nowrap"}
          >
            {element}
          </Td>
        );
      });
      return [tableData, row, rowValid];
    },
  );

  return tableRowInfo.map((contents, index) => {
    const [tableData, row, isValid] = contents;
    return (
      <Tr
        bgColor={isValid ? "inherit" : errorBackgroundColor}
        key={`row-${keyGetter(row)}`}
      >
        {leftFloat && (
          <Td bgColor="inherit" left={0} position="sticky">
            {leftFloat.builder(row)}
          </Td>
        )}
        {tableData}
        {rightFloat && (
          <Td bgColor="inherit" position="sticky" right={0}>
            {rightFloat.builder(row)}
          </Td>
        )}
      </Tr>
    );
  });
}

function renderSkeletonRows<RowType, ErrorType = void>(
  rowCount: number,
  columns: Column<RowType, ErrorType>[],
) {
  return Array.from({ length: rowCount }).map((_, index) => (
    // eslint-disable-next-line react/no-array-index-key -- Nothing else to use as a key
    <Tr key={`skeleton-row-${index}`}>
      {columns.map((column) => (
        <Td key={column.header} whiteSpace="nowrap">
          <Skeleton>Loading...</Skeleton>
        </Td>
      ))}
    </Tr>
  ));
}

export interface Column<RowType, ErrorType = void> {
  header: string;
  align?: TableCellProps["textAlign"];
  accessor?: string;
  transformer?: (row: RowType, index: number) => string | JSX.Element | null;
  maxWidth?: TableColumnHeaderProps["maxW"];
  minWidth?: TableColumnHeaderProps["minW"];
  whiteSpace?: TableColumnHeaderProps["whiteSpace"];
  errors?: (row: RowType) => ErrorType | undefined;
  errorTransformer?: (
    row: RowType,
    errors: ErrorType,
    index: number,
  ) => string | JSX.Element | null;
  fullWidth?: boolean;
}

export interface FloatingColumn<RowType> {
  header?: string;
  builder: (row: RowType) => string | JSX.Element | null;
}

export default RpTable;
