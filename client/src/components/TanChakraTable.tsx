import {
  Table,
  Tbody,
  Td,
  Th,
  Thead,
  Tr,
  useColorModeValue,
} from "@chakra-ui/react";
import { flexRender, useReactTable } from "@tanstack/react-table";
import React from "react";
import { useIsDesktop } from "../hooks/desktop";

interface Props<T> {
  table: ReturnType<typeof useReactTable<T>>;
}

export function TanChakraTable<T>(props: Props<T>) {
  const { table } = props;
  const isDesktop = useIsDesktop();

  const selectedRowBackgroundColor = useColorModeValue("gray.200", "gray.600");
  const hoverRowBackgroundColor = useColorModeValue("gray.50", "gray.700");

  return (
    <Table
      cursor={"default"}
      userSelect={"none"}
      size={"sm"}
      variant={"unstyled"}
    >
      <Thead>
        {table.getHeaderGroups().map((headerGroup) => (
          <Tr key={headerGroup.id}>
            {headerGroup.headers.map((header) => (
              <Th px={isDesktop ? 4 : 0} py={isDesktop ? 2 : 0} key={header.id}>
                {header.isPlaceholder
                  ? null
                  : flexRender(
                      header.column.columnDef.header,
                      header.getContext()
                    )}
              </Th>
            ))}
          </Tr>
        ))}
      </Thead>
      <Tbody>
        {table.getRowModel().rows.map((row) => (
          <Tr
            _hover={{
              backgroundColor:
                row.getIsSelected() === true
                  ? selectedRowBackgroundColor
                  : hoverRowBackgroundColor,
            }}
            backgroundColor={
              row.getIsSelected() === true
                ? selectedRowBackgroundColor
                : "inherit"
            }
            key={row.id}
            onClick={(e) => {
              if (row.getIsSelected()) {
              } else {
                row.toggleSelected(true);
              }
            }}
          >
            {row.getVisibleCells().map((cell) => (
              <Td px={isDesktop ? 4 : 0} py={isDesktop ? 2 : 0} key={cell.id}>
                {flexRender(cell.column.columnDef.cell, cell.getContext())}
              </Td>
            ))}
          </Tr>
        ))}
      </Tbody>
    </Table>
  );
}
