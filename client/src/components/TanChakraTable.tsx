import { Table, Tbody, Td, Tfoot, Th, Thead, Tr } from "@chakra-ui/react";
import { flexRender, useReactTable } from "@tanstack/react-table";
import React from "react";
import { useIsDesktop } from "../hooks/desktop";

interface Props<T> {
  table: ReturnType<typeof useReactTable<T>>;
}

export function TanChakraTable<T>(props: Props<T>) {
  const { table } = props;
  const isDesktop = useIsDesktop();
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
                row.getIsSelected() === true ? "gray.200" : "gray.50",
            }}
            backgroundColor={
              row.getIsSelected() === true ? "gray.200" : "inherit"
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
      {/* <Tfoot>
        {table.getFooterGroups().map((footerGroup) => (
          <Tr key={footerGroup.id}>
            {footerGroup.headers.map((header) => (
              <Th px={isDesktop ? 4 : 0} py={isDesktop ? 2 : 0} key={header.id}>
                {header.isPlaceholder
                  ? null
                  : flexRender(
                      header.column.columnDef.footer,
                      header.getContext()
                    )}
              </Th>
            ))}
          </Tr>
        ))}
      </Tfoot> */}
    </Table>
  );
}
