import {
  Flex,
  Skeleton,
  Table,
  TableColumnHeaderProps,
  TableHeadProps,
  TableProps,
  Tbody,
  Td,
  Th,
  Thead,
  Tr,
} from "@chakra-ui/react";
import React from "react";

interface Props<RowType> {
  rows?: RowType[];
  columns: Column<RowType>[];
  loadingRowCount?: number;
  noDataContent?: React.ReactElement;
  tableHeadProps?: TableHeadProps;
  tableColumnHeaderProps?: TableColumnHeaderProps;
  tableProps?: TableProps;
}

// TODO: Empty table view, error table view
export const RPTable = <RowType,>(props: Props<RowType>) => {
  const innerContent = props.rows
    ? renderRows(props.rows, props.columns)
    : renderSkeletonRows(props.loadingRowCount ?? 5, props.columns);

  const tableHasNoRows = props.rows && props.rows.length === 0;

  return (
    <>
      <Table {...props.tableProps}>
        <Thead {...props.tableHeadProps}>
          <Tr>
            {props.columns.map((column, index) => (
              <Th key={index} {...props.tableColumnHeaderProps}>
                {column.header}
              </Th>
            ))}
          </Tr>
        </Thead>
        <Tbody>{innerContent}</Tbody>
      </Table>
      {tableHasNoRows && (
        <Flex
          direction="column"
          justify={"center"}
          align="center"
          borderWidth="1px"
          borderTop={0}
          py={4}
          minH={"sm"}
        >
          {props.noDataContent ?? null}
        </Flex>
      )}
    </>
  );
};

function renderRows<RowType>(rows: RowType[], columns: Column<RowType>[]) {
  return rows.map((row, index) => (
    <Tr key={index}>
      {columns.map((column, index) => {
        const cell = row[column.accessor as keyof typeof row];
        const element = column.transformer?.(row) ?? cell;
        return (
          <Td whiteSpace="nowrap" key={index}>
            {element}
          </Td>
        );
      })}
    </Tr>
  ));
}

function renderSkeletonRows<RowType>(
  rowCount: number,
  columns: Column<RowType>[]
) {
  return [...Array(rowCount)].map((_, index) => (
    <Tr key={index}>
      {columns.map((column, index) => {
        // const cell = row[column.accessor as keyof typeof row];
        // const element = column.transformer?.(row) ?? cell;
        return (
          <Td whiteSpace="nowrap" key={index}>
            <Skeleton>
              {"Loading..."}
              {/* {element} */}
            </Skeleton>
          </Td>
        );
      })}
    </Tr>
  ));
}

export interface Column<RowType> {
  header: string | JSX.Element;
  accessor?: string;
  transformer?: (row: RowType) => string | JSX.Element;
}

export default RPTable;
